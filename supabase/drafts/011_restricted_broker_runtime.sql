-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Development-only, rollback by default. NOLOGIN role, no membership or external entitlements.
-- Trusted server must cryptographically verify JWT before setting transaction-local claims.
-- SQL GUC claims alone are not authentication. Do not grant this role to any client.
begin;
create role nivedge_broker_runtime nologin noinherit nosuperuser nobypassrls nocreaterole nocreatedb noreplication;
grant usage on schema private to nivedge_broker_runtime;
-- Helper runs only under the existing private definer boundary (postgres,
-- non-superuser on hosted Supabase). Keep it inaccessible to runtime and clients.
create function private.broker_runtime_session_ok(p_owner uuid,p_session uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare claims jsonb:=auth.jwt(); latest jsonb; epoch_ms numeric; t numeric; expiry numeric;
begin
 if auth.uid() is distinct from p_owner or claims->>'session_id' is distinct from p_session::text
   or claims->>'aal' is distinct from 'aal2' or claims->'is_anonymous'='true'::jsonb
   or claims#>'{app_metadata,nivedge_development}' is distinct from 'true'::jsonb
   or jsonb_typeof(claims->'exp') is distinct from 'number' or jsonb_typeof(claims->'amr') is distinct from 'array'
 then return false;end if;
 latest:=claims#>'{amr,0}';
 if latest->>'method' is distinct from 'totp' or jsonb_typeof(latest->'timestamp') is distinct from 'number' then return false;end if;
 epoch_ms:=extract(epoch from clock_timestamp());
 t:=(latest->>'timestamp')::numeric;expiry:=(claims->>'exp')::numeric;
 if t<>trunc(t) or expiry<>trunc(expiry) or t<0 or t>epoch_ms+30 or t+600<=epoch_ms or expiry<=epoch_ms then return false;end if;
 perform 1 from auth.sessions s join auth.users u on u.id=s.user_id
 where s.id=p_session and s.user_id=p_owner and s.aal='aal2' and (s.not_after is null or s.not_after>clock_timestamp())
 and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
 and (u.banned_until is null or u.banned_until<=clock_timestamp()) for share of s,u;
 return found;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end;$$;
revoke all on function private.broker_runtime_session_ok(uuid,uuid) from public,anon,authenticated,service_role,nivedge_broker_runtime;

create function private.runtime_record_broker_capture(p_session uuid,p_approval uuid,p_owner uuid,p_connection uuid,p_account text,p_revision bigint,p_evidence jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare receipt jsonb;
begin
 if not private.broker_runtime_session_ok(p_owner,p_session) then return jsonb_build_object('status','denied');end if;
 receipt:=private.record_revision_bound_broker_capture(p_approval,p_owner,p_connection,p_account,p_revision,p_evidence);
 if not private.broker_runtime_session_ok(p_owner,p_session) then raise exception 'Session expired during capture' using errcode='22023';end if;
 return receipt;
end;$$;
create function private.runtime_recover_broker_capture(p_session uuid,p_approval uuid,p_owner uuid,p_connection uuid,p_account text,p_revision bigint,p_evidence jsonb)
returns table("captureId" text,"storageDigest" text)
language plpgsql security definer set search_path='' as $$
begin
 if not private.broker_runtime_session_ok(p_owner,p_session) or p_evidence is null or octet_length(p_evidence::text)>2097152 then return;end if;
 return query select c.id::text as "captureId",c.storage_digest as "storageDigest"
from private.broker_evidence_captures c
join private.broker_evidence_capture_approvals a on a.id=c.approval_id
join private.broker_read_connections b on b.id=c.connection_id
join private.broker_read_credentials k on k.connection_id=b.id
join auth.users u on u.id=c.owner_id
where c.approval_id=p_approval::uuid and c.owner_id=p_owner::uuid and c.connection_id=p_connection::uuid
  and a.owner_id=c.owner_id and a.connection_id=c.connection_id and a.provider_account_id=p_account::text
  and a.provider_code='zerodha_kite' and a.enabled and a.valid_until>clock_timestamp()
  and b.owner_id=c.owner_id and b.provider_code='zerodha_kite' and b.provider_account_id=p_account::text
  and b.revision=p_revision::bigint and b.enabled and b.revoked_at is null
  and k.owner_id=b.owner_id and k.provider_code=b.provider_code
  and k.expires_at_ms>floor(extract(epoch from clock_timestamp())*1000)
  and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
  and (u.banned_until is null or u.banned_until<=clock_timestamp())
  and c.source_reference=p_evidence::jsonb#>>'{scope,sourceReference}'
  and c.normalized_evidence=p_evidence::jsonb
  and c.storage_digest=encode(sha256(convert_to(p_evidence::jsonb::text,'UTF8')),'hex');
end;$$;

-- No raw secret ever returned by this boundary, only encrypted envelopes.
-- An approved active capture entitlement is required for read/replace.
create function private.broker_runtime_read_right(p_owner uuid,p_connection uuid,p_provider text)
returns boolean language sql security invoker set search_path='' as $$
 select exists(select 1 from private.broker_evidence_capture_approvals a
 join private.broker_read_connections c on c.id=a.connection_id
 where a.owner_id=p_owner and a.connection_id=p_connection and a.provider_code=p_provider
 and a.enabled and a.valid_until>clock_timestamp() and c.enabled and c.revoked_at is null
 and c.owner_id=p_owner and c.provider_code=p_provider and c.provider_account_id=a.provider_account_id
 for update of c for share of a);
$$;
revoke all on function private.broker_runtime_read_right(uuid,uuid,text) from public,anon,authenticated,service_role,nivedge_broker_runtime;
create function private.runtime_read_broker_credential(p_session uuid,p_owner uuid,p_connection uuid,p_provider text)
returns table("keyVersion" text,"nonceHex" text,"ciphertextHex" text,"expiresAtMs" text,revision text)
language plpgsql security definer set search_path='' as $$
begin
 if not private.broker_runtime_session_ok(p_owner,p_session) or not private.broker_runtime_read_right(p_owner,p_connection,p_provider) then return;end if;
 return query select * from private.read_broker_read_credential(p_owner,p_connection,p_provider);
end;$$;
create function private.runtime_replace_broker_credential(p_session uuid,p_owner uuid,p_connection uuid,p_provider text,p_expected bigint,p_key text,p_nonce text,p_cipher text,p_expiry bigint)
returns text language plpgsql security definer set search_path='' as $$
declare receipt text;
begin
 if not private.broker_runtime_session_ok(p_owner,p_session) or not private.broker_runtime_read_right(p_owner,p_connection,p_provider) then return 'denied';end if;
 receipt:=private.replace_broker_read_credential(p_owner,p_connection,p_provider,p_expected,p_key,p_nonce,p_cipher,p_expiry);
 if not private.broker_runtime_session_ok(p_owner,p_session) or not private.broker_runtime_read_right(p_owner,p_connection,p_provider) then raise exception 'Credential permission changed' using errcode='22023';end if;
 return receipt;
end;$$;
create function private.runtime_disable_broker_connection(p_session uuid,p_owner uuid,p_connection uuid,p_provider text)
returns text language plpgsql security definer set search_path='' as $$
declare receipt text;
begin
 if not private.broker_runtime_session_ok(p_owner,p_session) then return 'denied';end if;
 receipt:=private.disable_broker_read_connection(p_owner,p_connection,p_provider);
 if not private.broker_runtime_session_ok(p_owner,p_session) then raise exception 'Session expired during disconnect' using errcode='22023';end if;
 return receipt;
end;$$;
create function private.runtime_issue_broker_state(p_session uuid,p_digest text,p_owner uuid,p_provider text,p_issued bigint,p_expiry bigint)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not private.broker_runtime_session_ok(p_owner,p_session) then return false;end if;
 return private.issue_broker_authorization_state(p_digest,p_owner,p_session,p_provider,p_issued,p_expiry);
end;$$;
create function private.runtime_consume_broker_state(p_session uuid,p_digest text,p_owner uuid,p_provider text,p_now bigint)
returns table(digest text,"userId" text,"sessionId" text,"providerCode" text,"issuedAtMs" text,"expiresAtMs" text)
language plpgsql security definer set search_path='' as $$
begin
 if not private.broker_runtime_session_ok(p_owner,p_session) then return;end if;
 return query select * from private.consume_broker_authorization_state(p_digest,p_owner,p_session,p_provider,p_now);
end;$$;
revoke all on function private.runtime_record_broker_capture(uuid,uuid,uuid,uuid,text,bigint,jsonb),private.runtime_recover_broker_capture(uuid,uuid,uuid,uuid,text,bigint,jsonb),private.runtime_read_broker_credential(uuid,uuid,uuid,text),private.runtime_replace_broker_credential(uuid,uuid,uuid,text,bigint,text,text,text,bigint),private.runtime_disable_broker_connection(uuid,uuid,uuid,text),private.runtime_issue_broker_state(uuid,text,uuid,text,bigint,bigint),private.runtime_consume_broker_state(uuid,text,uuid,text,bigint) from public,anon,authenticated,service_role;
grant execute on function private.runtime_record_broker_capture(uuid,uuid,uuid,uuid,text,bigint,jsonb),private.runtime_recover_broker_capture(uuid,uuid,uuid,uuid,text,bigint,jsonb),private.runtime_read_broker_credential(uuid,uuid,uuid,text),private.runtime_replace_broker_credential(uuid,uuid,uuid,text,bigint,text,text,text,bigint),private.runtime_disable_broker_connection(uuid,uuid,uuid,text),private.runtime_issue_broker_state(uuid,text,uuid,text,bigint,bigint),private.runtime_consume_broker_state(uuid,text,uuid,text,bigint) to nivedge_broker_runtime;
rollback;
