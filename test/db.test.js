import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('database enforces tenant isolation, atomic import, optimistic versions and owner-only reconciliation',async()=>{
 const db=new PGlite();
 const owner='00000000-0000-4000-8000-000000000001', stranger='00000000-0000-4000-8000-000000000002', operator='00000000-0000-4000-8000-000000000003';
 const q=(s,p=[])=>db.query(s,p).then(x=>x.rows);
 const as=async(id)=>{await db.exec('reset role;set role authenticated');await q("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
 try{
  await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';grant usage on schema auth to authenticated;");
  await q("insert into auth.users values($1,'owner@example.test',now()),($2,'stranger@example.test',now()),($3,'operator@example.test',now())",[owner,stranger,operator]);
  await db.exec(await readFile(new URL('../sql/001_workspace.sql',import.meta.url),'utf8'));
  await q("insert into rd_private.owner_allowlist values('owner@example.test')");
  await db.exec('set role anon');
  await assert.rejects(q('select * from public.rd_shipments'),/permission denied/i);
  await assert.rejects(q("select public.rd_create_workspace('Blocked')"),/permission denied/i);
  await as(owner);
  const [{id:ws}]=await q("select public.rd_create_workspace('Pilot depot') as id");
  const shipment={reference:'RD-123',recipient:'Synthetic',zone:'Market',payment:'COD',cod_minor:64900};
  const imp=(rows)=>q('select public.rd_import_shipments($1,$2::jsonb)',[ws,JSON.stringify(rows)]);
  await imp([shipment]);await assert.rejects(imp([{...shipment,reference:'RD-456'},shipment]),/already exist/);
  const rows=await q('select * from public.rd_shipments');assert.equal(rows.length,1);let [{id}]=rows;
  await assert.rejects(q("update public.rd_shipments set state='Delivered'"),/permission denied/);
  const move=(version,action,value='')=>q('select public.rd_transition($1,$2,$3,$4,$5)',[ws,id,version,action,value]);
  await as(stranger);await assert.rejects(q("select public.rd_create_workspace('Blocked')"),/approved pilot owners/);assert.equal((await q('select * from public.rd_shipments')).length,0);
  await assert.rejects(move(0,'assign','Rider'),/access denied/);
  await db.exec('reset role');await q("insert into public.rd_members values($1,$2,'operator')",[ws,operator]);
  await as(operator);assert.equal((await q('select * from public.rd_shipments')).length,1);await move(0,'assign','Rider');await assert.rejects(move(0,'deliver'),/Shipment changed/);await move(1,'deliver');
  await assert.rejects(move(2,'reconcile'),/Only workspace owners/);
  await as(owner);await move(2,'reconcile');await assert.rejects(move(3,'reconcile'),/not awaiting/);
  const [final]=await q('select * from public.rd_shipments');assert.equal(final.version,3);assert.ok(final.reconciled_at);assert.equal(final.cod_minor,64900);
  assert.equal((await q('select * from public.rd_events')).length,5);
 }finally{await db.close();}
});
