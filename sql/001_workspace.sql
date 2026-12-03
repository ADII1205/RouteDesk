begin;
create schema if not exists rd_private;
revoke all on schema rd_private from public, anon;
grant usage on schema rd_private to authenticated;

create table rd_private.owner_allowlist (
 email text primary key check (email=lower(btrim(email)) and char_length(email)<=254)
);
revoke all on rd_private.owner_allowlist from public,anon,authenticated;

create table public.rd_workspaces (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(btrim(name)) between 3 and 60),
 created_at timestamptz not null default now()
);
create table public.rd_members (
 workspace_id uuid not null references public.rd_workspaces(id),
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('owner','operator')),
 primary key (workspace_id,user_id)
);
create index rd_members_user on public.rd_members(user_id,workspace_id);
create table public.rd_shipments (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.rd_workspaces(id),
 reference text not null check (reference ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
 recipient text not null check (char_length(btrim(recipient)) between 1 and 80),
 zone text not null check (char_length(btrim(zone)) between 1 and 50),
 payment text not null check (payment in ('COD','PREPAID')),
 cod_minor integer not null check (cod_minor between 0 and 99999999),
 state text not null default 'Queued' check (state in ('Queued','Out for delivery','Exception','Delivered','Returned')),
 rider text check (rider is null or char_length(btrim(rider)) between 1 and 60),
 exception_reason text check (exception_reason is null or exception_reason in ('Customer unavailable','Address incomplete','Payment issue','Refused delivery','Other')),
 reconciled_at timestamptz,
 version integer not null default 0 check (version >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(workspace_id,reference),
 check ((payment='COD' and cod_minor>0) or (payment='PREPAID' and cod_minor=0)),
 check (reconciled_at is null or (payment='COD' and state='Delivered'))
);
create index rd_shipments_workspace_created on public.rd_shipments(workspace_id,created_at desc,id);
create table public.rd_events (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.rd_workspaces(id),
 actor_id uuid references auth.users(id) on delete set null,
 reference text not null,
 action text not null,
 detail text not null default '',
 created_at timestamptz not null default now()
);
create index rd_events_workspace_created on public.rd_events(workspace_id,created_at desc,id);
alter table public.rd_workspaces enable row level security;
alter table public.rd_members enable row level security;
alter table public.rd_shipments enable row level security;
alter table public.rd_events enable row level security;
revoke all on public.rd_workspaces,public.rd_members,public.rd_shipments,public.rd_events from public,anon,authenticated;
grant select on public.rd_workspaces,public.rd_members,public.rd_shipments,public.rd_events to authenticated;
create policy rd_member_self on public.rd_members for select to authenticated using (user_id=(select auth.uid()));
create policy rd_workspace_read on public.rd_workspaces for select to authenticated using (exists(select 1 from public.rd_members m where m.workspace_id=rd_workspaces.id and m.user_id=(select auth.uid())));
create policy rd_shipment_read on public.rd_shipments for select to authenticated using (exists(select 1 from public.rd_members m where m.workspace_id=rd_shipments.workspace_id and m.user_id=(select auth.uid())));
create policy rd_event_read on public.rd_events for select to authenticated using (exists(select 1 from public.rd_members m where m.workspace_id=rd_events.workspace_id and m.user_id=(select auth.uid())));

create function rd_private.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path='' as $f$
declare who uuid:=auth.uid(); result uuid;
begin
 if who is null then raise exception 'Sign-in required.' using errcode='42501'; end if;
 if not exists (select 1 from auth.users u join rd_private.owner_allowlist a on a.email=lower(u.email) where u.id=who and u.email_confirmed_at is not null) then raise exception 'Workspace creation is restricted to approved pilot owners.' using errcode='42501'; end if;
 if p_name is null or char_length(btrim(p_name)) not between 3 and 60 then raise exception 'Workspace name must be 3–60 characters.'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(who::text,912));
 if (select count(*) from public.rd_members where user_id=who and role='owner') >= 5 then raise exception 'Maximum five owned workspaces.'; end if;
 insert into public.rd_workspaces(name) values (btrim(p_name)) returning id into result;
 insert into public.rd_members values (result,who,'owner');
 insert into public.rd_events (workspace_id,actor_id,reference,action) values (result,who,'Workspace','created');
 return result;
end;$f$;

create function rd_private.import_shipments(p_workspace uuid,p_drafts jsonb) returns integer
language plpgsql security definer set search_path='' as $f$
declare who uuid:=auth.uid(); how_many integer;
begin
 if who is null or not exists(select 1 from public.rd_members where workspace_id=p_workspace and user_id=who) then raise exception 'Workspace access denied.' using errcode='42501'; end if;
 if jsonb_typeof(p_drafts) is distinct from 'array' then raise exception 'Expected an array of shipments.'; end if;
 how_many=jsonb_array_length(p_drafts);
 if how_many not between 1 and 200 then raise exception 'Import 1–200 shipments at a time.'; end if;
 perform 1 from public.rd_workspaces where id=p_workspace for update;
 if (select count(*) from public.rd_shipments where workspace_id=p_workspace)+how_many > 400 then raise exception 'This pilot workspace supports 400 shipments.'; end if;
 insert into public.rd_shipments(workspace_id,reference,recipient,zone,payment,cod_minor)
 select p_workspace,upper(btrim(x.reference)),btrim(x.recipient),btrim(x.zone),upper(btrim(x.payment)),x.cod_minor
 from jsonb_to_recordset(p_drafts) x(reference text,recipient text,zone text,payment text,cod_minor integer);
 insert into public.rd_events(workspace_id,actor_id,reference,action,detail) values(p_workspace,who,'Batch','import',how_many::text||' shipment(s)');
 return how_many;
exception when unique_violation then raise exception 'One or more shipment references already exist. No shipments were imported.' using errcode='23505';
end;$f$;

create function rd_private.transition(p_workspace uuid,p_id uuid,p_version integer,p_action text,p_value text) returns void
language plpgsql security definer set search_path='' as $f$
declare who uuid:=auth.uid(); member_role text; s public.rd_shipments%rowtype;
begin
 select role into member_role from public.rd_members where workspace_id=p_workspace and user_id=who;
 if who is null or member_role is null then raise exception 'Workspace access denied.' using errcode='42501'; end if;
 select * into s from public.rd_shipments where workspace_id=p_workspace and id=p_id for update;
 if not found then raise exception 'Shipment not found.'; end if;
 if s.version is distinct from p_version then raise exception 'Shipment changed. Reload and try again.' using errcode='40001'; end if;
 case p_action
 when 'assign' then
  if s.state not in ('Queued','Out for delivery') or p_value is null or char_length(btrim(p_value)) not between 1 and 60 then raise exception 'Assign an open shipment to a rider.'; end if;
  s.state:='Out for delivery';s.rider:=btrim(p_value);
 when 'exception' then
  if s.state<>'Out for delivery' or p_value is null or p_value not in ('Customer unavailable','Address incomplete','Payment issue','Refused delivery','Other') then raise exception 'Choose a valid delivery exception.'; end if;
  s.state:='Exception';s.exception_reason:=p_value;
 when 'retry' then
  if s.state<>'Exception' then raise exception 'Only exceptions can be retried.'; end if;
  s.state:='Queued';s.rider:=null;s.exception_reason:=null;
 when 'return' then
  if s.state<>'Exception' then raise exception 'Only exceptions can be returned.'; end if;
  s.state:='Returned';
 when 'deliver' then
  if s.state<>'Out for delivery' then raise exception 'Dispatch before confirming delivery.'; end if;
  s.state:='Delivered';
 when 'reconcile' then
  if member_role<>'owner' then raise exception 'Only workspace owners can reconcile cash.' using errcode='42501'; end if;
  if s.state<>'Delivered' or s.payment<>'COD' or s.reconciled_at is not null then raise exception 'Shipment is not awaiting cash reconciliation.'; end if;
  s.reconciled_at:=clock_timestamp();
 else raise exception 'Unknown shipment action.';
 end case;
 update public.rd_shipments set state=s.state,rider=s.rider,exception_reason=s.exception_reason,reconciled_at=s.reconciled_at,version=s.version+1,updated_at=clock_timestamp() where id=s.id;
 insert into public.rd_events(workspace_id,actor_id,reference,action,detail) values(p_workspace,who,s.reference,p_action,case when p_action in ('assign','exception') then btrim(p_value) else '' end);
end;$f$;

revoke all on function rd_private.create_workspace(text),rd_private.import_shipments(uuid,jsonb),rd_private.transition(uuid,uuid,integer,text,text) from public,anon,authenticated;
grant execute on function rd_private.create_workspace(text),rd_private.import_shipments(uuid,jsonb),rd_private.transition(uuid,uuid,integer,text,text) to authenticated;

create function public.rd_create_workspace(p_name text) returns uuid
 language sql security invoker set search_path='' as 'select rd_private.create_workspace(p_name)';
create function public.rd_import_shipments(p_workspace uuid,p_drafts jsonb) returns integer
 language sql security invoker set search_path='' as 'select rd_private.import_shipments(p_workspace,p_drafts)';
create function public.rd_transition(p_workspace uuid,p_id uuid,p_version integer,p_action text,p_value text default '') returns void
 language sql security invoker set search_path='' as 'select rd_private.transition(p_workspace,p_id,p_version,p_action,p_value)';
revoke all on function public.rd_create_workspace(text),public.rd_import_shipments(uuid,jsonb),public.rd_transition(uuid,uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.rd_create_workspace(text),public.rd_import_shipments(uuid,jsonb),public.rd_transition(uuid,uuid,integer,text,text) to authenticated;
commit;
