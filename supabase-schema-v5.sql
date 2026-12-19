-- Apply after v2. Existing posts and authored recommendations stay intact.
begin;
alter table public.spots add column if not exists details jsonb;
alter table public.spots add column if not exists place_id uuid;
create index if not exists spots_place_posts on public.spots(place_id,id desc) where shared;
create index if not exists spots_public_kind on public.spots(kind,id desc) where shared;
create index if not exists spots_public_bounds on public.spots(lat,lng) where shared;

-- A distinct place is created per original post. Adding a visit explicitly links
-- to an existing place. No merging by name alone across different locations.
update public.spots set place_id=gen_random_uuid()
  where kind in ('spot','cafe') and shared and place_id is null;
create or replace function public.check_walk_spot() returns trigger
language plpgsql security invoker set search_path='' as $$
declare p public.spots; v jsonb;
begin
  if new.details is not null then
    if jsonb_typeof(new.details)<>'object' or pg_column_size(new.details)>100000 or
       (new.details - 'images' - 'path') <> '{}'::jsonb or
       jsonb_typeof(new.details->'images') is distinct from 'array' or
       jsonb_typeof(new.details->'path') is distinct from 'array' or
       jsonb_array_length(new.details->'images')>9 or jsonb_array_length(new.details->'path')>600 then
      raise exception 'Invalid post';
    end if;
    for v in select jsonb_array_elements(new.details->'images') loop
      if jsonb_typeof(v)<>'string' or not ((v#>>'{}') ~ ('^'||new.user_id::text||'/spot-[a-zA-Z0-9-]+[.]jpg$')) then
        raise exception 'Invalid photo';
      end if;
    end loop;
    for v in select jsonb_array_elements(new.details->'path') loop
      if new.kind is distinct from 'route' or jsonb_typeof(v)<>'object' or
         (v-'lat'-'lng') <> '{}'::jsonb or jsonb_typeof(v->'lat') is distinct from 'number' or
         jsonb_typeof(v->'lng') is distinct from 'number' or
         abs((v->>'lat')::numeric)>90 or abs((v->>'lng')::numeric)>180 then
        raise exception 'Invalid public route';
      end if;
    end loop;
  end if;
  if new.photo_path is not null and not (new.photo_path ~ ('^'||new.user_id::text||'/spot-[a-zA-Z0-9-]+[.]jpg$')) then
    raise exception 'Invalid cover';
  end if;
  if new.shared and new.kind in ('spot','cafe') then
    if tg_op='UPDATE' and old.place_id is not null then
      new.place_id=old.place_id;
      if exists(select 1 from public.spots where place_id=old.place_id and id<>old.id and shared) then
        new.name=old.name; new.lat=old.lat; new.lng=old.lng; new.kind=old.kind;
      end if;
    elsif new.place_id is null then
      new.place_id=gen_random_uuid();
    else
      select * into p from public.spots where place_id=new.place_id and shared order by id limit 1;
      if not found then raise exception 'Place unavailable'; end if;
      new.name=p.name; new.kind=p.kind; new.lat=p.lat; new.lng=p.lng;
    end if;
  else new.place_id=null;
  end if;
  return new;
end $$;
drop trigger if exists check_walk_spot on public.spots;
create trigger check_walk_spot before insert or update on public.spots for each row execute function public.check_walk_spot();

create table if not exists public.spot_reports(
 id bigint generated always as identity primary key,
 reporter uuid not null references auth.users(id) on delete cascade,
 spot_id bigint not null references public.spots(id) on delete cascade,
 reason text not null check(length(trim(reason)) between 1 and 600),
 created_at timestamptz not null default now(),
 decision text not null default 'pending' check(decision in ('pending','dismissed','hidden')),
 unique(reporter,spot_id)
);
alter table public.spot_reports enable row level security;
revoke all on public.spot_reports from anon,authenticated,public;
grant insert(reporter,spot_id,reason) on public.spot_reports to authenticated;
grant select,update(decision) on public.spot_reports to service_role;
drop policy if exists send_report on public.spot_reports;
create policy send_report on public.spot_reports for insert to authenticated with check(
 reporter=auth.uid() and decision='pending'
 and exists (select 1 from public.spots where id=spot_id and shared and user_id<>auth.uid())
);
create or replace function public.walk_post_visible(post_id bigint) returns boolean
 language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.spot_reports where spot_id=post_id and decision='hidden')
$$;
revoke all on function public.walk_post_visible(bigint) from public;
grant execute on function public.walk_post_visible(bigint) to anon,authenticated;
drop policy if exists moderation_gate on public.spots;
create policy moderation_gate on public.spots as restrictive for select to anon,authenticated
 using(user_id=auth.uid() or public.walk_post_visible(id));
notify pgrst, 'reload schema';
commit;
