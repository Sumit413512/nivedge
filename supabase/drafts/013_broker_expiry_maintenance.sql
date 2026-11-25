-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Development-only expiry cleanup. No scheduling, no user-facing access.
begin;
create index broker_read_credentials_expiry_idx on private.broker_read_credentials(expires_at_ms,connection_id);
-- Trusted maintenance operator only; no runtime or client grants.
-- Use the database clock, bound work, skip locked rows, retain approvals/evidence.
create function private.cleanup_expired_broker_material(p_limit integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare cutoff bigint:=floor(extract(epoch from clock_timestamp())*1000); states integer; credentials integer;
begin
 if p_limit is null or p_limit<1 or p_limit>500 then
   raise exception 'Invalid maintenance batch limit' using errcode='22023';
 end if;
 with picked as materialized (
   select s.digest from private.broker_authorization_states s where s.expires_at_ms<=cutoff
   order by s.expires_at_ms,s.digest limit p_limit for update skip locked
 ), removed as (
   delete from private.broker_authorization_states s using picked p where s.digest=p.digest and s.expires_at_ms<=cutoff returning s.digest
 ) select count(*)::integer into states from removed;
 -- Match existing credential rotation lock order (connection first).
 -- Max revision is deliberately skipped, not wrapped.
 with picked as materialized (
   select c.id from private.broker_read_connections c join private.broker_read_credentials k on k.connection_id=c.id
   where k.expires_at_ms<=cutoff and c.revision<9007199254740991
   order by k.expires_at_ms,c.id limit p_limit for update of c skip locked
 ), removed as (
   delete from private.broker_read_credentials k using picked p where k.connection_id=p.id and k.expires_at_ms<=cutoff returning k.connection_id
 ), bumped as (
   update private.broker_read_connections c set revision=c.revision+1 from removed r where c.id=r.connection_id returning c.id
 ) select count(*)::integer into credentials from bumped;
 return jsonb_build_object('expiredStatesRemoved',states,'expiredCredentialsRemoved',credentials);
end;$$;
revoke all on function private.cleanup_expired_broker_material(integer) from public,anon,authenticated,service_role,nivedge_broker_runtime;
rollback;
