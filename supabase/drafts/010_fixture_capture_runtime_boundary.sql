-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- DISPOSABLE LOCAL ROLE REHEARSAL ONLY. Do not execute on hosted databases.
-- Requires drafts 007, 008, 009 in same rollback transaction.
-- No login, role membership, credential resolution, or production grants.
begin;
create role nivedge_fixture_capture_runtime nologin noinherit nobypassrls nocreaterole nocreatedb;
grant usage on schema private to nivedge_fixture_capture_runtime;

-- Deliberately narrow private SECURITY DEFINER boundary. Trusted server must
-- verify JWT cryptographically before installing transaction-local claims;
-- SQL claims by themselves are not proof of JWT authenticity. Role is local
-- fixture-only, not a client role. No dynamic SQL, fixed empty search_path.
-- Final design needs reviewed non-superuser owner and production role lifecycle.
create function private.fixture_record_session_bound_capture(p_session uuid,p_approval uuid,p_owner uuid,p_connection uuid,p_account text,p_revision bigint,p_evidence jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare session_expiry timestamptz; response jsonb;
begin
 if auth.uid() is distinct from p_owner or auth.jwt()->>'session_id' is distinct from p_session::text or
    auth.jwt()->>'aal' is distinct from 'aal2' then return jsonb_build_object('status','denied');end if;
 select s.not_after into session_expiry from auth.sessions s
 where s.id=p_session and s.user_id=p_owner and s.aal='aal2' and (s.not_after is null or s.not_after>clock_timestamp())
 for share;
 if not found then return jsonb_build_object('status','denied');end if;
 response:=private.record_revision_bound_broker_capture(p_approval,p_owner,p_connection,p_account,p_revision,p_evidence);
 if session_expiry is not null and session_expiry<=clock_timestamp() then
   raise exception 'Session expired during capture' using errcode='22023';
 end if;
 return response;
end;
$$;
revoke all on function private.fixture_record_session_bound_capture(uuid,uuid,uuid,uuid,text,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.fixture_record_session_bound_capture(uuid,uuid,uuid,uuid,text,bigint,jsonb) to nivedge_fixture_capture_runtime;
-- No access to the inner functions, tables, or auth schema is granted.
rollback;
