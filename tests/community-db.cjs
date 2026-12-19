// Run with PGlite on NODE_PATH. Entire database is ephemeral, never production.
const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const db=new PGlite();
 const a='00000000-0000-0000-0000-000000000001',b='00000000-0000-0000-0000-000000000002';
 const v2=fs.readFileSync('supabase-schema-v2.sql','utf8');
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 insert into auth.users values ('${a}'),('${b}');
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.current_id',true),'')::uuid$$;
 grant usage on schema auth to authenticated, anon;
 ${v2.slice(v2.indexOf('create table if not exists public.spots'),v2.indexOf('insert into storage.buckets'))}
 grant all on public.spots to authenticated;grant select on public.spots to anon;
 grant usage on all sequences in schema public to authenticated;`);
 const migration=fs.readFileSync('supabase-schema-v5.sql','utf8');
 await db.exec(migration);await db.exec(migration);
 const asUser=id=>db.exec(`reset role; set role authenticated; set test.current_id='${id}'`);
 const count=async()=>Number((await db.query('select count(*) n from spots')).rows[0].n);
 await asUser(a);
 await db.exec(`insert into spots(user_id,route_id,kind,name,shared) values ('${a}','discover','cafe','Garden',true),('${a}','private','spot','Home',false)`);
 await asUser(b);
 assert.equal(await count(),1);
 await db.exec(`insert into spots(user_id,route_id,kind,place_id,name,shared) select '${b}','discover','cafe',place_id,'Wrong',true from spots where id=1`);
 assert.equal((await db.query('select name from spots where id=3')).rows[0].name,'Garden');
 await assert.rejects(db.exec(`insert into spot_reports(reporter,spot_id,reason) values ('${a}',1,'fake')`));
 await db.exec(`insert into spot_reports(reporter,spot_id,reason) values ('${b}',1,'incorrect')`);
 await assert.rejects(db.query('select * from spot_reports'));
 await assert.rejects(db.exec("update spot_reports set decision='hidden'"));
 await db.exec("reset role;set role service_role;update spot_reports set decision='hidden';reset role;set role anon;set test.current_id=''");
 assert.equal(await count(),1);
 await asUser(a);
 assert.equal(await count(),3);
 await assert.rejects(db.exec(`insert into spots(user_id,route_id,kind,details) values ('${a}','discover','route','{"images":[],"path":[{"lat":1,"lng":103,"timestamp":1700000000}]}')`));
 await db.close(); console.log('PASS place identity, private reports, moderation visibility, ownership and public path limits');
})().catch(e=>{console.error(e.message);process.exitCode=1});
