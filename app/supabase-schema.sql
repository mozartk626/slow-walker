-- =========================================================
-- 遛狗 app · Supabase 建表脚本
-- 在 Supabase Dashboard → SQL Editor 里整段粘贴执行
-- =========================================================

-- 1. 走过的路线
create table if not exists public.visits (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  route_id    text not null,
  walked_on   date not null default current_date,
  created_at  timestamptz not null default now(),
  unique (user_id, route_id)
);

-- 2. 只允许本人读写自己的记录
alter table public.visits enable row level security;

drop policy if exists "read own visits"   on public.visits;
drop policy if exists "insert own visits" on public.visits;
drop policy if exists "update own visits" on public.visits;
drop policy if exists "delete own visits" on public.visits;

create policy "read own visits"
  on public.visits for select
  using (auth.uid() = user_id);

create policy "insert own visits"
  on public.visits for insert
  with check (auth.uid() = user_id);

create policy "update own visits"
  on public.visits for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "delete own visits"
  on public.visits for delete
  using (auth.uid() = user_id);

-- 3. 查询加速
create index if not exists visits_user_idx on public.visits (user_id);

-- =========================================================
-- 给狗起名字 / 保存资料
-- =========================================================
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  dog_name    text,
  dog_breed   text,
  dog_weight  int,
  dog_sex     text default 'other',
  bio         text,
  dog_photo_path text,
  avatar_path text,
  updated_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "read own profile"   on public.profiles;
drop policy if exists "upsert own profile" on public.profiles;

create policy "read own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "upsert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);
