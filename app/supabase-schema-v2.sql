-- =========================================================
-- 遛狗 app · v2 建表脚本
-- 在 Supabase Dashboard → SQL Editor 里整段粘贴执行
--
-- 新增三块：
--   1. walks      每天一次遛狗记录（running log 形态）
--   2. profiles   个人页 / 狗的资料 / 头像
--   3. spots      路线上的地点照片与标记（可推荐给别人）
-- =========================================================

-- ---------------------------------------------------------
-- 1. 每日遛狗记录
--    和旧的 visits 不同：这是「某天走了哪条路线 + 走了多久 + 备注」
--    同一天同一条路线可以记多次（早晚各一次）
-- ---------------------------------------------------------
create table if not exists public.walks (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  route_id    text not null,
  walked_on   date not null default current_date,
  started_at  timestamptz,
  minutes     int,
  mood        text,                 -- 和 MOODS 的 key 对应
  weather     text,                 -- 当时的天气摘要，例如 "阴 · 28°C"
  note        text,
  created_at  timestamptz not null default now()
);

alter table public.walks enable row level security;

drop policy if exists "read own walks"   on public.walks;
drop policy if exists "insert own walks" on public.walks;
drop policy if exists "update own walks" on public.walks;
drop policy if exists "delete own walks" on public.walks;

create policy "read own walks"
  on public.walks for select using (auth.uid() = user_id);
create policy "insert own walks"
  on public.walks for insert with check (auth.uid() = user_id);
create policy "update own walks"
  on public.walks for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own walks"
  on public.walks for delete using (auth.uid() = user_id);

create index if not exists walks_user_day_idx on public.walks (user_id, walked_on desc);

-- ---------------------------------------------------------
-- 2. 个人资料（含狗）
-- ---------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  dog_name    text,
  dog_breed   text,
  dog_weight  int,
  dog_birth   date,
  dog_sex     text default 'other',   -- 'female' | 'male' | 'other'
  bio         text,
  avatar_path text,        -- storage 里的路径，例如 "<uid>/avatar.jpg"
  dog_photo_path text,     -- "<uid>/dog.jpg"
  updated_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "read own profile"   on public.profiles;
drop policy if exists "insert own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;

create policy "read own profile"
  on public.profiles for select using (auth.uid() = id);
create policy "insert own profile"
  on public.profiles for insert with check (auth.uid() = id);
create policy "update own profile"
  on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- ---------------------------------------------------------
-- 3. 路线上的地点 / 照片 / 标记
--    shared = true 时，别人也能看到（推荐给别人）
-- ---------------------------------------------------------
create table if not exists public.spots (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  route_id    text not null,
  name        text,
  kind        text,          -- 'photo' | 'water' | 'shade' | 'cafe' | 'view' | 'warning'
  note        text,
  photo_path  text,          -- storage 路径
  lat         double precision,
  lng         double precision,
  shared      boolean not null default true,
  created_at  timestamptz not null default now()
);

alter table public.spots enable row level security;

drop policy if exists "read shared spots" on public.spots;
drop policy if exists "read own spots"    on public.spots;
drop policy if exists "insert own spots"  on public.spots;
drop policy if exists "update own spots"  on public.spots;
drop policy if exists "delete own spots"  on public.spots;

-- 公开的（shared）任何人都能看；自己的不论是否公开都能看
create policy "read shared spots"
  on public.spots for select using (shared = true or auth.uid() = user_id);
create policy "insert own spots"
  on public.spots for insert with check (auth.uid() = user_id);
create policy "update own spots"
  on public.spots for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own spots"
  on public.spots for delete using (auth.uid() = user_id);

create index if not exists spots_route_idx on public.spots (route_id, created_at desc);
create index if not exists spots_user_idx  on public.spots (user_id);

-- ---------------------------------------------------------
-- 4. Storage：照片桶
--    路径约定： <user_id>/<文件名>
-- ---------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('walk-photos', 'walk-photos', true)
on conflict (id) do nothing;

drop policy if exists "walk photos public read"  on storage.objects;
drop policy if exists "walk photos own insert"   on storage.objects;
drop policy if exists "walk photos own update"   on storage.objects;
drop policy if exists "walk photos own delete"   on storage.objects;

create policy "walk photos public read"
  on storage.objects for select
  using (bucket_id = 'walk-photos');

create policy "walk photos own insert"
  on storage.objects for insert
  with check (bucket_id = 'walk-photos' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "walk photos own update"
  on storage.objects for update
  using (bucket_id = 'walk-photos' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "walk photos own delete"
  on storage.objects for delete
  using (bucket_id = 'walk-photos' and auth.uid()::text = (storage.foldername(name))[1]);
