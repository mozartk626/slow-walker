-- =========================================================
-- supabase-schema-v3.sql — GPS 实时轨迹
-- ---------------------------------------------------------
-- 在 SQL Editor 里整段跑一次。可重复执行。
--
-- 设计：
--   tracks        一次 GPS 记录（开始到结束）
--   track_points  轨迹点，一条 track 有几百到几千个点
--
-- track_points 不加 RLS 读策略给所有人：
--   只有本人能读自己的轨迹点。别人只能看到 tracks 的汇总
--   （距离、时长、起终点），看不到逐点轨迹 —— 那是隐私。
-- =========================================================

-- ---------- 一次记录 ----------
create table if not exists public.tracks (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  route_id     text,                                  -- 可选：手动关联到预设路线
  started_at   timestamptz not null,
  ended_at     timestamptz,
  minutes      integer,
  distance_m   integer,                               -- 实际走的距离（米）
  point_count  integer default 0,
  mood         text,
  weather      text,
  note         text,
  shared       boolean default false,                 -- 默认不公开轨迹
  created_at   timestamptz default now()
);

create index if not exists tracks_user_idx
  on public.tracks (user_id, started_at desc);

alter table public.tracks enable row level security;

drop policy if exists "tracks read own" on public.tracks;
create policy "tracks read own" on public.tracks
  for select using (auth.uid() = user_id);

drop policy if exists "tracks read shared" on public.tracks;
create policy "tracks read shared" on public.tracks
  for select using (shared = true);

drop policy if exists "tracks insert own" on public.tracks;
create policy "tracks insert own" on public.tracks
  for insert with check (auth.uid() = user_id);

drop policy if exists "tracks update own" on public.tracks;
create policy "tracks update own" on public.tracks
  for update using (auth.uid() = user_id);

drop policy if exists "tracks delete own" on public.tracks;
create policy "tracks delete own" on public.tracks
  for delete using (auth.uid() = user_id);

-- ---------- 轨迹点 ----------
create table if not exists public.track_points (
  id          bigint generated always as identity primary key,
  track_id    bigint not null references public.tracks(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  seq         integer not null,                       -- 顺序，从 0 开始
  lat         double precision not null,
  lng         double precision not null,
  accuracy_m  real,
  speed_mps   real,
  at          timestamptz not null
);

create index if not exists track_points_track_idx
  on public.track_points (track_id, seq);

alter table public.track_points enable row level security;

drop policy if exists "points read own" on public.track_points;
create policy "points read own" on public.track_points
  for select using (auth.uid() = user_id);

drop policy if exists "points insert own" on public.track_points;
create policy "points insert own" on public.track_points
  for insert with check (auth.uid() = user_id);

drop policy if exists "points delete own" on public.track_points;
create policy "points delete own" on public.track_points
  for delete using (auth.uid() = user_id);

-- ---------- 权限 ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.tracks to authenticated;
grant select, insert, delete on public.track_points to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ---------- 给 walks 补上 track 关联 ----------
alter table public.walks
  add column if not exists track_id bigint references public.tracks(id) on delete set null;
alter table public.walks
  add column if not exists distance_m integer;
