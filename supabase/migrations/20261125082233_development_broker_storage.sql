-- NIVEDGE Development only. Owner authorized internal development 2026-11-25.
-- No provider access, runtime grants, credentials, external requests or production approval.
begin;
-- Reviewed source: 006_private_broker_authorization_state.sql
create table private.broker_authorization_states (
  digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  provider_code text not null check(provider_code in ('zerodha_kite','upstox','dhanhq_partner')),
  issued_at_ms bigint not null check(issued_at_ms between 0 and 9007199254440991),
  expires_at_ms bigint not null check(expires_at_ms=issued_at_ms+300000)
);
alter table private.broker_authorization_states enable row level security;
revoke all on table private.broker_authorization_states from public,anon,authenticated,service_role;
create index broker_authorization_states_session_idx on private.broker_authorization_states(session_id);
create index broker_authorization_states_user_idx on private.broker_authorization_states(user_id);
create index broker_authorization_states_expiry_idx on private.broker_authorization_states(expires_at_ms);

-- Server-only invocation, with a freshly authenticated caller identity supplied by
-- the trusted service. No browser-accessible function or SECURITY DEFINER.
create function private.issue_broker_authorization_state(p_digest text,p_user uuid,p_session uuid,p_provider text,p_issued bigint,p_expiry bigint)
returns boolean language sql security invoker set search_path='' as $$
  with stamp as materialized (select floor(extract(epoch from clock_timestamp())*1000)::bigint as ms),
  live_session as materialized (
    select s.id from auth.sessions s join auth.users u on u.id=s.user_id cross join stamp
    where s.id=p_session and s.user_id=p_user and u.is_anonymous is not true
      and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
      and (u.banned_until is null or u.banned_until<=clock_timestamp())
      and (s.not_after is null or s.not_after>clock_timestamp())
      and p_issued between stamp.ms-10000 and stamp.ms and p_expiry=p_issued+300000
    for share of s,u
  ), inserted as (
    insert into private.broker_authorization_states(digest,user_id,session_id,provider_code,issued_at_ms,expires_at_ms)
    select p_digest,p_user,p_session,p_provider,p_issued,p_expiry from live_session
    on conflict(digest) do nothing returning digest
  ) select exists(select 1 from inserted);
$$;
revoke all on function private.issue_broker_authorization_state(text,uuid,uuid,text,bigint,bigint) from public,anon,authenticated,service_role;

create function private.consume_broker_authorization_state(p_digest text,p_user uuid,p_session uuid,p_provider text,p_now bigint)
returns table(digest text,"userId" text,"sessionId" text,"providerCode" text,"issuedAtMs" text,"expiresAtMs" text)
language sql security invoker set search_path='' as $$
  with stamp as materialized (select floor(extract(epoch from clock_timestamp())*1000)::bigint as ms),
  live_session as materialized (
    select s.id from auth.sessions s join auth.users u on u.id=s.user_id cross join stamp
    where s.id=p_session and s.user_id=p_user and u.is_anonymous is not true
      and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
      and (u.banned_until is null or u.banned_until<=clock_timestamp())
      and (s.not_after is null or s.not_after>clock_timestamp())
      and p_now between stamp.ms-10000 and stamp.ms
    for share of s,u
  ), removed as (
    delete from private.broker_authorization_states a using live_session,stamp
    where a.digest=p_digest and a.user_id=p_user and a.session_id=live_session.id
      and a.provider_code=p_provider and a.issued_at_ms<=p_now and a.expires_at_ms>stamp.ms
    returning a.*
  )
  select r.digest,r.user_id::text,r.session_id::text,r.provider_code,r.issued_at_ms::text,r.expires_at_ms::text from removed r;
$$;
revoke all on function private.consume_broker_authorization_state(text,uuid,uuid,text,bigint) from public,anon,authenticated,service_role;

-- Expired rows require a future approved maintenance job. Do not schedule it now.

-- Reviewed source: 008_private_broker_read_credentials.sql
create table private.broker_read_connections (
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 provider_code text not null check(provider_code in ('zerodha_kite','upstox','dhanhq_partner')),
 provider_account_id text not null check(provider_account_id ~ '^[A-Za-z0-9_-]{1,80}$'),
 revision bigint not null default 1 check(revision between 1 and 9007199254740991),
 enabled boolean not null default false,
 revoked_at timestamptz,
 unique(id,owner_id,provider_code),
 check(not enabled or revoked_at is null)
);
create table private.broker_read_credentials (
 connection_id uuid primary key,
 owner_id uuid not null,
 provider_code text not null,
 key_version text not null check(key_version ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
 nonce_hex text not null check(nonce_hex ~ '^[a-f0-9]{24}$'),
 ciphertext_hex text not null check(ciphertext_hex ~ '^[a-f0-9]+$' and length(ciphertext_hex) between 34 and 16416 and length(ciphertext_hex)%2=0),
 expires_at_ms bigint not null check(expires_at_ms between 1 and 9007199254740991),
 foreign key(connection_id,owner_id,provider_code) references private.broker_read_connections(id,owner_id,provider_code) on delete cascade
);
alter table private.broker_read_connections enable row level security;
alter table private.broker_read_credentials enable row level security;
revoke all on table private.broker_read_connections,private.broker_read_credentials from public,anon,authenticated,service_role;
create index broker_read_connections_owner_idx on private.broker_read_connections(owner_id);

-- Only a future dedicated trusted server can invoke these after fresh session,
-- provider identity, rights and key-management checks. No browser or admin UI.
create function private.replace_broker_read_credential(p_owner uuid,p_connection uuid,p_provider text,p_expected bigint,p_key text,p_nonce text,p_cipher text,p_expiry bigint)
returns text language plpgsql security invoker set search_path='' as $$
declare conn private.broker_read_connections;
begin
 select * into conn from private.broker_read_connections c where c.id=p_connection and c.owner_id=p_owner and c.provider_code=p_provider for update;
 if not found then return 'denied'::text; end if;
 if conn.enabled is not true or conn.revoked_at is not null then return 'denied'::text; end if;
 perform 1 from auth.users u where u.id=p_owner and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb and (u.banned_until is null or u.banned_until<=clock_timestamp()) for share of u;
 if not found then return 'denied';end if;
 if conn.revision is distinct from p_expected then return 'conflict';end if;
 if p_expiry<=floor(extract(epoch from clock_timestamp())*1000) then return 'denied';end if;
 insert into private.broker_read_credentials(connection_id,owner_id,provider_code,key_version,nonce_hex,ciphertext_hex,expires_at_ms)
 values(p_connection,p_owner,p_provider,p_key,p_nonce,p_cipher,p_expiry)
 on conflict(connection_id) do update set key_version=excluded.key_version,nonce_hex=excluded.nonce_hex,ciphertext_hex=excluded.ciphertext_hex,expires_at_ms=excluded.expires_at_ms;
 update private.broker_read_connections set revision=revision+1 where id=p_connection;
 return 'stored';
end;
$$;
create function private.read_broker_read_credential(p_owner uuid,p_connection uuid,p_provider text)
returns table("keyVersion" text,"nonceHex" text,"ciphertextHex" text,"expiresAtMs" text,revision text)
language sql security invoker set search_path='' as $$
 select k.key_version,k.nonce_hex,k.ciphertext_hex,k.expires_at_ms::text,c.revision::text
 from private.broker_read_connections c join private.broker_read_credentials k on k.connection_id=c.id
 join auth.users u on u.id=c.owner_id
 where c.id=p_connection and c.owner_id=p_owner and c.provider_code=p_provider and c.enabled and c.revoked_at is null
 and k.expires_at_ms>floor(extract(epoch from clock_timestamp())*1000)
 and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb and (u.banned_until is null or u.banned_until<=clock_timestamp());
$$;
-- Local disable and erase only. Provider revocation is a separate required
-- action with its own receipt; do not represent local disable as provider revoke.
create function private.disable_broker_read_connection(p_owner uuid,p_connection uuid,p_provider text)
returns text language plpgsql security invoker set search_path='' as $$
declare conn private.broker_read_connections;
begin
 select * into conn from private.broker_read_connections c where c.id=p_connection and c.owner_id=p_owner and c.provider_code=p_provider for update;
 if not found then return 'denied';end if;
 delete from private.broker_read_credentials where connection_id=p_connection;
 if conn.revoked_at is not null then return 'already_disabled';end if;
 update private.broker_read_connections set enabled=false,revoked_at=clock_timestamp(),revision=revision+1 where id=p_connection;
 return 'disabled';
end;
$$;
revoke all on function private.replace_broker_read_credential(uuid,uuid,text,bigint,text,text,text,bigint),private.read_broker_read_credential(uuid,uuid,text),private.disable_broker_read_connection(uuid,uuid,text) from public,anon,authenticated,service_role;

-- Reviewed source: 007_private_broker_evidence_capture.sql
create table private.broker_evidence_capture_approvals (
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 connection_id uuid not null,
 provider_code text not null check(provider_code='zerodha_kite'),
 provider_account_id text not null check(provider_account_id ~ '^[A-Za-z0-9]{1,32}$'),
 rights_reference text not null check(char_length(rights_reference) between 1 and 256),
 valid_until timestamptz not null check(isfinite(valid_until)),
 enabled boolean not null default false,
 unique(id,owner_id,connection_id)
);
create table private.broker_evidence_captures (
 id uuid primary key default gen_random_uuid(),
 approval_id uuid not null,
 owner_id uuid not null,
 connection_id uuid not null,
 source_reference text not null check(source_reference ~ '^[A-Za-z0-9._-]{1,80}$'),
 trading_date date not null,
 captured_at timestamptz not null check(isfinite(captured_at)),
 recorded_at timestamptz not null default clock_timestamp(),
 input_digest text not null check(input_digest ~ '^[a-f0-9]{64}$'),
 storage_digest text not null check(storage_digest ~ '^[a-f0-9]{64}$'),
 normalized_evidence jsonb not null check(jsonb_typeof(normalized_evidence)='object' and octet_length(normalized_evidence::text)<=2097152),
 foreign key(approval_id,owner_id,connection_id) references private.broker_evidence_capture_approvals(id,owner_id,connection_id) on delete cascade,
 unique(owner_id,connection_id,source_reference),
 check((captured_at at time zone 'Asia/Kolkata')::date=trading_date)
);
alter table private.broker_evidence_capture_approvals enable row level security;
alter table private.broker_evidence_captures enable row level security;
revoke all on table private.broker_evidence_capture_approvals,private.broker_evidence_captures from public,anon,authenticated,service_role;
create index broker_capture_approval_scope_idx on private.broker_evidence_captures(approval_id,owner_id,connection_id);
create index broker_capture_approval_owner_idx on private.broker_evidence_capture_approvals(owner_id);

-- Trusted server must independently validate actual provider account, connection,
-- normalized record content/digest and approved rights before calling. This is
-- not a data API and no role is granted execution. SQL binds scope and receipt.
create function private.record_broker_evidence_capture(p_approval uuid,p_owner uuid,p_connection uuid,p_account text,p_evidence jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 approval private.broker_evidence_capture_approvals;
 prior private.broker_evidence_captures;
 ref text; stamp timestamptz; day date; fingerprint text; key uuid; input_hash text;
begin
 if p_evidence is null or jsonb_typeof(p_evidence) is distinct from 'object' or octet_length(p_evidence::text)>2097152 or
   (p_evidence-array['methodologyVersion','provider','scope','digest','orders','trades','reconciliation','duplicateOrderRows','duplicateTradeRows','coverage','sourceCoverage','publicPerformanceAllowed'])<>'{}'::jsonb or
   not (p_evidence ?& array['methodologyVersion','provider','scope','digest','orders','trades','reconciliation','duplicateOrderRows','duplicateTradeRows','coverage','sourceCoverage','publicPerformanceAllowed']) or
   p_evidence->>'methodologyVersion' is distinct from 'kite-equity-daily-evidence-v1' or p_evidence->>'provider' is distinct from 'zerodha_kite' or
   p_evidence->>'sourceCoverage' is distinct from 'unknown' or p_evidence->'publicPerformanceAllowed' is distinct from 'false'::jsonb or
   jsonb_typeof(p_evidence->'scope') is distinct from 'object' or
   ((p_evidence->'scope')-array['ownerId','connectionId','tradingDate','sourceReference','capturedAt'])<>'{}'::jsonb or
   p_evidence#>>'{scope,ownerId}' is distinct from p_owner::text or p_evidence#>>'{scope,connectionId}' is distinct from p_connection::text or
   jsonb_typeof(p_evidence->'orders') is distinct from 'array' or jsonb_typeof(p_evidence->'trades') is distinct from 'array' or
   jsonb_typeof(p_evidence->'reconciliation') is distinct from 'array' or jsonb_typeof(p_evidence->'coverage') is distinct from 'object'
 then raise exception 'Invalid normalized capture' using errcode='22023';end if;
 if jsonb_array_length(p_evidence->'orders')>2000 or jsonb_array_length(p_evidence->'trades')>2000 or
   jsonb_array_length(p_evidence->'reconciliation')<>jsonb_array_length(p_evidence->'orders')
 then raise exception 'Capture capacity exceeded' using errcode='22023';end if;
 ref:=p_evidence#>>'{scope,sourceReference}'; input_hash:=p_evidence->>'digest';
 if ref is null or ref !~ '^[A-Za-z0-9._-]{1,80}$' or input_hash is null or input_hash !~ '^[a-f0-9]{64}$' or
   coalesce(p_evidence#>>'{scope,tradingDate}','') !~ '^\d{4}-\d{2}-\d{2}$' or
   coalesce(p_evidence#>>'{scope,capturedAt}','') !~ '(Z|[+-][0-9]{2}:[0-9]{2})$'
 then raise exception 'Invalid capture identity' using errcode='22023';end if;
 stamp:=(p_evidence#>>'{scope,capturedAt}')::timestamptz;day:=(p_evidence#>>'{scope,tradingDate}')::date;
 if not isfinite(stamp) or stamp>clock_timestamp() or (stamp at time zone 'Asia/Kolkata')::date<>day
 then raise exception 'Invalid capture time' using errcode='22023';end if;
 select * into approval from private.broker_evidence_capture_approvals a
 where a.id=p_approval and a.owner_id=p_owner and a.connection_id=p_connection and a.provider_account_id=p_account
   and a.enabled and a.valid_until>clock_timestamp() for share;
 if not found then return jsonb_build_object('status','denied');end if;
 perform 1 from auth.users u where u.id=p_owner and u.is_anonymous is not true
   and u.raw_app_meta_data->'nivedge_development'='true'::jsonb and (u.banned_until is null or u.banned_until<=clock_timestamp()) for share of u;
 if not found then return jsonb_build_object('status','denied');end if;
 -- Serialize capture-key retries across approval revisions; no duplicate writes.
 perform pg_advisory_xact_lock(hashtextextended('broker-capture:'||p_owner::text||':'||p_connection::text||':'||ref,0));
 if approval.valid_until<=clock_timestamp() then return jsonb_build_object('status','denied');end if;
 fingerprint:=encode(sha256(convert_to(p_evidence::text,'UTF8')),'hex');
 select * into prior from private.broker_evidence_captures c where c.owner_id=p_owner and c.connection_id=p_connection and c.source_reference=ref;
 if found then
   if prior.approval_id is distinct from p_approval or prior.storage_digest is distinct from fingerprint or prior.normalized_evidence is distinct from p_evidence
   then return jsonb_build_object('status','capture_conflict');end if;
   return jsonb_build_object('status','already_recorded','captureId',prior.id,'storageDigest',fingerprint);
 end if;
 insert into private.broker_evidence_captures(approval_id,owner_id,connection_id,source_reference,trading_date,captured_at,input_digest,storage_digest,normalized_evidence)
 values(p_approval,p_owner,p_connection,ref,day,stamp,input_hash,fingerprint,p_evidence) returning id into key;
 return jsonb_build_object('status','recorded','captureId',key,'storageDigest',fingerprint);
end;
$$;
revoke all on function private.record_broker_evidence_capture(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;

-- Reviewed source: 009_revision_bound_broker_capture.sql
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

-- Bind approval to immutable connection/account identity. No default entitlements.
alter table private.broker_read_connections add constraint broker_read_connection_account_scope unique(id,owner_id,provider_code,provider_account_id);
alter table private.broker_evidence_capture_approvals add constraint broker_capture_connection_scope_fk foreign key(connection_id,owner_id,provider_code,provider_account_id) references private.broker_read_connections(id,owner_id,provider_code,provider_account_id) on delete cascade;
create index broker_capture_connection_scope_idx on private.broker_evidence_capture_approvals(connection_id,owner_id,provider_code,provider_account_id);
create function private.prevent_broker_read_identity_change() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (new.id,new.owner_id,new.provider_code,new.provider_account_id) is distinct from (old.id,old.owner_id,old.provider_code,old.provider_account_id)
 then raise exception 'Broker connection identity is immutable' using errcode='22023';end if;
 return new;
end;
$$;
revoke all on function private.prevent_broker_read_identity_change() from public,anon,authenticated,service_role;
create trigger broker_read_connection_identity_immutable before update on private.broker_read_connections for each row execute function private.prevent_broker_read_identity_change();

commit;
