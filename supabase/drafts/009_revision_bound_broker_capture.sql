-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Requires draft 007 (capture) and 008 (credentials) inside the same rollback transaction.
-- Final deployment must grant only the reviewed guarded write boundary, never the
-- unguarded underlying function. No runtime grants or real data in this draft.
begin;
create function private.record_revision_bound_broker_capture(p_approval uuid,p_owner uuid,p_connection uuid,p_account text,p_revision bigint,p_evidence jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare conn private.broker_read_connections; expiry bigint; answer jsonb;
begin
 select * into conn from private.broker_read_connections c
 where c.id=p_connection and c.owner_id=p_owner and c.provider_code='zerodha_kite'
 and c.provider_account_id=p_account and c.revision=p_revision and c.enabled and c.revoked_at is null
 for share;
 if not found then return jsonb_build_object('status','denied');end if;
 select k.expires_at_ms into expiry from private.broker_read_credentials k
 where k.connection_id=p_connection and k.owner_id=p_owner and k.provider_code='zerodha_kite'
 for share;
 if not found or expiry<=floor(extract(epoch from clock_timestamp())*1000) then return jsonb_build_object('status','denied');end if;
 -- Locks remain held across nested write; replace/disable cannot race the commit.
 -- An exception rolls back the nested write if the credential expires while waiting
 -- for approval or the capture-key lock. It is not caught as successful storage.
 answer:=private.record_broker_evidence_capture(p_approval,p_owner,p_connection,p_account,p_evidence);
 if expiry<=floor(extract(epoch from clock_timestamp())*1000) then raise exception 'Credential expired during capture' using errcode='22023';end if;
 return answer;
end;
$$;
revoke all on function private.record_revision_bound_broker_capture(uuid,uuid,uuid,text,bigint,jsonb) from public,anon,authenticated,service_role;
rollback;
