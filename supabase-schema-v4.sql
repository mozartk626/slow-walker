-- =========================================================
-- supabase-schema-v4.sql — 路线数据搬到云端 + 用户自建路线
-- ---------------------------------------------------------
-- 在 SQL Editor 里整段跑一次。可重复执行。
--
-- 设计：
--   routes 一条路线。三种来源：
--     source = 'seed'   内置路线（r1…r12），所有人可见，只有 service_role 能改
--     source = 'track'  用户走完一条 GPS 轨迹后「存成路线」
--     source = 'manual' 用户手填的路线（预留）
--
--   可见性：
--     公开路线（shared = true）任何人（含未登录）都能读
--     自己的路线，不管 shared，自己都能读
--     只有本人能改 / 删自己的
--
--   注意：anon 也要能 select routes，否则未登录首页没有路线。
--   RLS 策略对 anon 同样生效（auth.uid() 为 null）。
-- =========================================================

create table if not exists public.routes (
  id           text primary key,                 -- 'r1'…'r12'（种子）或 'u-<uuid>'
  user_id      uuid references auth.users(id) on delete cascade,  -- null = 内置
  source       text not null default 'seed'
                 check (source in ('seed', 'track', 'manual')),
  title        text not null,
  summary      text,
  mood         text[] not null default '{}',     -- ['clear','rain'] …
  distance_km  numeric(5,2) not null default 0,
  walk_min     integer not null default 0,
  shade_pct    integer not null default 0 check (shade_pct between 0 and 100),
  offleash     boolean not null default false,
  covered      boolean not null default false,
  verified     boolean not null default true,
  verified_at  date,
  transit      text not null default 'none',     -- none | optional | grab-home | grab-both
  loop         boolean not null default true,
  dogs_allowed text not null default 'full',     -- full | partial
  waypoints    text[] not null default '{}',     -- 关联 PLACES 的 key
  water        text[] not null default '{}',
  highlight    text,
  caution      text,
  -- 自建路线：来自哪条轨迹，以及（可选的）简化后的折线
  track_id     bigint references public.tracks(id) on delete set null,
  path         jsonb,                            -- [{lat,lng}, …] 简化后
  shared       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists routes_user_idx   on public.routes (user_id);
create index if not exists routes_shared_idx on public.routes (shared) where shared = true;
create index if not exists routes_source_idx on public.routes (source);

alter table public.routes enable row level security;

drop policy if exists "routes read shared"  on public.routes;
drop policy if exists "routes read own"     on public.routes;
drop policy if exists "routes insert own"   on public.routes;
drop policy if exists "routes update own"   on public.routes;
drop policy if exists "routes delete own"   on public.routes;

-- 公开路线（含内置种子）谁都能读；自己的不论是否公开都能读
create policy "routes read shared"
  on public.routes for select using (shared = true);
create policy "routes read own"
  on public.routes for select using (auth.uid() = user_id);

-- 只能写自己的，且不能给自己挂成 seed
create policy "routes insert own"
  on public.routes for insert
  with check (auth.uid() = user_id and source <> 'seed');

create policy "routes update own"
  on public.routes for update
  using (auth.uid() = user_id and source <> 'seed')
  with check (auth.uid() = user_id and source <> 'seed');

create policy "routes delete own"
  on public.routes for delete
  using (auth.uid() = user_id and source <> 'seed');

-- 权限：匿名只能读
grant usage on schema public to anon, authenticated;
grant select on public.routes to anon;
grant select, insert, update, delete on public.routes to authenticated;

-- updated_at 自动维护
create or replace function public.touch_routes_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists routes_touch_updated_at on public.routes;
create trigger routes_touch_updated_at
  before update on public.routes
  for each row execute function public.touch_routes_updated_at();

-- ---------------------------------------------------------
-- 种子路线：把 app/data.js 里的 r1…r12 灌进去。
-- 注意：这段由 data.js 自动生成，改路线数据请改 data.js 后重新生成，
-- 别直接手改这里的值（会跟客户端对不上）。
insert into public.routes
  (id, source, title, summary, mood, distance_km, walk_min, shade_pct,
   offleash, covered, verified, verified_at, transit, loop, dogs_allowed,
   waypoints, water, highlight, caution, shared)
values
  ($$r1$$, $$seed$$, $$Chatsworth 环线$$, $$出门右转绕一圈回来。几乎没人，全程树荫，不想跟任何人说话就走这条。$$, array[$$clear$$,$$rain$$], 2, 30, 88, false, false, true, $$2026-12-14$$, $$none$$, true, $$full$$, array[$$chatsworth$$,$$nassim$$], array[]::text[], $$雨树在 Nassim 那一段连成一片$$, null, true),
  ($$r2$$, $$seed$$, $$Tiong Bahru Park 狗跑道$$, $$唯一能在 30 分钟内走到的 off-leash 点。穿过 Havelock 那一段比较吵。$$, array[$$run$$], 2.3, 32, 55, true, false, true, $$2026-12-14$$, $$none$$, true, $$full$$, array[$$tiongbahru$$], array[]::text[], $$狗跑道是围起来的，可以真的放绳$$, $$Havelock Road 两个大路口，中大型犬要收短绳$$, true),
  ($$r3$$, $$seed$$, $$Emerald Hill 后巷$$, $$往东走 1 公里，钻进排屋巷子。安静、有遮荫、狗少。$$, array[$$clear$$], 2.4, 35, 70, false, false, true, $$2026-12-14$$, $$none$$, true, $$full$$, array[$$emerald$$], array[]::text[], $$土生华人排屋，慢慢走很好看$$, $$巷子窄，遇到婴儿车要让$$, true),
  ($$r4$$, $$seed$$, $$植物园 Napier 进 · Bukit Timah 出$$, $$你的主力路线。走进去，穿园，出来打车。树荫最厚的一条。$$, array[$$green$$,$$sit$$], 4.1, 52, 85, false, false, true, $$2026-12-14$$, $$grab-home$$, false, $$full$$, array[$$napiergate$$,$$sbg$$,$$btgate$$], array[$$sbg$$], $$Tyersall 一带的雨树和棕榈，人少$$, $$Learning Forest 高架步道和 boardwalk 禁狗，走地面路；Orchid Garden 也禁$$, true),
  ($$r5$$, $$seed$$, $$Dempsey 往返$$, $$走到 Dempsey，找家户外的店坐下喝水，再走回来。咖啡 + 狗 + 树荫三合一。$$, array[$$sit$$,$$green$$], 5, 58, 78, false, false, true, $$2026-12-14$$, $$optional$$, true, $$full$$, array[$$loewen$$,$$dempsey$$], array[$$dempsey$$,$$loewen$$], $$Loewen Road 那一段，两侧全是老树$$, $$Dempsey 周末人多，狗容易兴奋$$, true),
  ($$r6$$, $$seed$$, $$植物园 → Dempsey 串起来$$, $$从 Tanglin Gate 进，穿到西侧出，走去 Dempsey 吃东西，打车回。$$, array[$$green$$,$$sit$$], 4.6, 62, 80, false, false, true, $$2026-12-14$$, $$grab-home$$, false, $$full$$, array[$$tanglingate$$,$$sbg$$,$$dempsey$$], array[$$dempsey$$], $$一次走完两种景：园子和山坡$$, $$植物园西侧出口到 Dempsey 要过 Holland Road，走有灯的地方$$, true),
  ($$r7$$, $$seed$$, $$Rail Corridor 南段$$, $$打车到 Buona Vista 端，沿旧铁道往北走，走够了打车回。$$, array[$$green$$,$$clear$$], 3.5, 45, 65, false, false, true, $$2026-12-14$$, $$grab-both$$, false, $$full$$, array[$$railcorridor$$,$$onenorth$$], array[]::text[], $$旧火车站和枕木，新加坡最像“别的地方”的一段$$, $$北段通往 Bukit Timah Nature Reserve 的支线禁狗，别走进去$$, true),
  ($$r8$$, $$seed$$, $$HortPark + Canopy$$, $$打车 10 分钟，园内走一圈，在 Canopy 坐下来吃饭。人比狗更享受的一条。$$, array[$$sit$$,$$green$$], 2.5, 35, 60, false, false, true, $$2026-12-14$$, $$grab-both$$, true, $$full$$, array[$$hortpark$$], array[$$hortpark$$], $$园内的主题花园，一区一区看过去$$, $$园内部分步道有台阶，中大型犬走主路$$, true),
  ($$r9$$, $$seed$$, $$Mayfair Park 狗跑道$$, $$打车 12 分钟。你家附近最实用的“正经狗公园”。$$, array[$$run$$], 0.8, 25, 45, true, false, true, $$2026-12-14$$, $$grab-both$$, true, $$full$$, array[$$mayfair$$], array[]::text[], $$Bukit Timah 第一个狗跑道，围起来的$$, $$23kg 的狗打车：GrabPet 一般只能载一只中大型犬，叫车前确认车型$$, true),
  ($$r10$$, $$seed$$, $$Tanjong Beach$$, $$打车 12 分钟，海边 + 沙滩，狗可以牵绳下水。工作日下午人少。$$, array[$$run$$,$$clear$$], 2, 40, 25, false, false, true, $$2026-12-14$$, $$grab-both$$, true, $$partial$$, array[$$tanjong$$], array[]::text[], $$新加坡唯一能让你觉得“出来了”的海边$$, $$沙滩需牵绳，全程不能放绳。沙滩暴晒，下午 4 点后去；进 Sentosa 要过闸，狗走人行通道$$, true),
  ($$r12$$, $$seed$$, $$Palawan Dog Run$$, $$打车 12 分钟到 Sentosa。围起来的草地，真的能放绳跑，园内有饮水点。免费。$$, array[$$run$$], 1.2, 35, 30, true, false, true, $$2026-12-14$$, $$grab-both$$, true, $$partial$$, array[$$palawan$$], array[]::text[], $$Sentosa 官方唯一明确可放绳的狗场，9am–9pm，围栏围起来的草地$$, $$狗场无人看管，全程必须自己盯着；狗发情期或具攻击性的不能进；场内禁带零食和食物。烈性犬种（Mastiff、Rottweiler、German Shepherd 等）在公共场所必须牵绳戴口罩$$, true),
  ($$r11$$, $$seed$$, $$有盖步道 + 一小段（待实地确认）$$, $$下雨天的保底方案。沿组屋区有盖走廊走一段，随时能折返。$$, array[$$rain$$], 1.8, 28, 95, false, true, false, null, $$none$$, true, $$partial$$, array[$$tiongcorr$$], array[]::text[], $$几乎全程有盖$$, $$有盖走廊的路线还没实地走过，哪几段允许带狗需要确认。商场内部不能带狗，只能走连廊和户外$$, true)
on conflict (id) do update set
  title        = excluded.title,
  summary      = excluded.summary,
  mood         = excluded.mood,
  distance_km  = excluded.distance_km,
  walk_min     = excluded.walk_min,
  shade_pct    = excluded.shade_pct,
  offleash     = excluded.offleash,
  covered      = excluded.covered,
  verified     = excluded.verified,
  verified_at  = excluded.verified_at,
  transit      = excluded.transit,
  loop         = excluded.loop,
  dogs_allowed = excluded.dogs_allowed,
  waypoints    = excluded.waypoints,
  water        = excluded.water,
  highlight    = excluded.highlight,
  caution      = excluded.caution,
  shared       = excluded.shared;
