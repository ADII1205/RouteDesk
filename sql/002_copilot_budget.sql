begin;
create table rd_private.coach_uses (
 workspace_id uuid not null references public.rd_workspaces(id),
 user_id uuid not null references auth.users(id) on delete cascade,
 hour_bucket timestamptz not null,
 claimed integer not null check (claimed between 1 and 6),
 primary key(workspace_id,user_id,hour_bucket)
);
create index rd_coach_bucket on rd_private.coach_uses(hour_bucket);
revoke all on rd_private.coach_uses from public,anon,authenticated;

create function rd_private.claim_coach(p_workspace uuid) returns boolean
language plpgsql security definer set search_path='' as $f$
declare who uuid:=auth.uid(); h timestamptz:=date_trunc('hour',now(),'UTC'); d timestamptz:=date_trunc('day',now(),'UTC'); v integer;
begin
 if who is null or not exists(select 1 from public.rd_members where workspace_id=p_workspace and user_id=who) then raise exception 'Workspace access denied.' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(492381215);
 if coalesce((select sum(claimed) from rd_private.coach_uses where hour_bucket>=d),0)>=100 then return false; end if;
 if coalesce((select sum(claimed) from rd_private.coach_uses where hour_bucket>=d and workspace_id=p_workspace),0)>=24 then return false; end if;
 if coalesce((select sum(claimed) from rd_private.coach_uses where hour_bucket=h and user_id=who),0)>=6 then return false; end if;
 insert into rd_private.coach_uses values(p_workspace,who,h,1)
 on conflict(workspace_id,user_id,hour_bucket) do update set claimed=coach_uses.claimed+1 returning claimed into v;
 return v>0;
end;$f$;
revoke all on function rd_private.claim_coach(uuid) from public,anon,authenticated;
grant execute on function rd_private.claim_coach(uuid) to authenticated;
create function public.rd_claim_coach(p_workspace uuid) returns boolean
 language sql security invoker set search_path='' as 'select rd_private.claim_coach(p_workspace)';
revoke all on function public.rd_claim_coach(uuid) from public,anon,authenticated;
grant execute on function public.rd_claim_coach(uuid) to authenticated;
commit;
