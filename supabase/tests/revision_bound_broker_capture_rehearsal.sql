begin;
-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Private normalized evidence capture. No activation, provider entitlement,
-- publication permission or runtime role grants. Rollback by default.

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

-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Ciphertext only; no runtime grants or real provider credentials. Rollback by default.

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

-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Requires draft 007 (capture) and 008 (credentials) inside the same rollback transaction.
-- Final deployment must grant only the reviewed guarded write boundary, never the
-- unguarded underlying function. No runtime grants or real data in this draft.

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
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); approval uuid:=gen_random_uuid();
 expiry bigint:=floor(extract(epoch from clock_timestamp())*1000)+60000;
 stamp timestamptz:=clock_timestamp()-interval '1 second'; e jsonb; r jsonb; first_receipt jsonb; checks integer:=0;
begin
 insert into auth.users(id,raw_app_meta_data) values(a,'{"nivedge_development":true}'),(b,'{"nivedge_development":true}');
 insert into private.broker_read_connections(id,owner_id,provider_code,provider_account_id,enabled) values(c,a,'zerodha_kite','FIXTURE1',true);
 insert into private.broker_evidence_capture_approvals(id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until,enabled)
 values(approval,a,c,'zerodha_kite','FIXTURE1','rollback-fixture-not-a-license',clock_timestamp()+interval '1 hour',true);
 e:=jsonb_build_object('methodologyVersion','kite-equity-daily-evidence-v1','provider','zerodha_kite',
 'scope',jsonb_build_object('ownerId',a,'connectionId',c,'tradingDate',(stamp at time zone 'Asia/Kolkata')::date,
 'sourceReference','revision-fixture-capture','capturedAt',to_char(stamp at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
 'digest',repeat('a',64),'orders','[]'::jsonb,'trades','[]'::jsonb,'reconciliation','[]'::jsonb,'duplicateOrderRows',0,'duplicateTradeRows',0,
 'coverage','{"reportedFilledOrders":0,"quantityMatchedFilledOrders":0}'::jsonb,'sourceCoverage','unknown','publicPerformanceAllowed',false);
 assert private.record_revision_bound_broker_capture(approval,a,c,'FIXTURE1',1,e)->>'status'='denied';checks:=checks+1;
 assert private.replace_broker_read_credential(a,c,'zerodha_kite',1,'fixture-v1',repeat('a',24),repeat('b',34),expiry)='stored';
 assert private.record_revision_bound_broker_capture(approval,a,c,'FIXTURE1',1,e)->>'status'='denied';checks:=checks+1;
 assert private.record_revision_bound_broker_capture(approval,b,c,'FIXTURE1',2,e)->>'status'='denied';checks:=checks+1;
 assert private.record_revision_bound_broker_capture(approval,a,c,'WRONG',2,e)->>'status'='denied';checks:=checks+1;
 first_receipt:=private.record_revision_bound_broker_capture(approval,a,c,'FIXTURE1',2,e);
 assert first_receipt->>'status'='recorded';checks:=checks+1;
 r:=private.record_revision_bound_broker_capture(approval,a,c,'FIXTURE1',2,e);
 assert r->>'status'='already_recorded' and r->>'captureId'=first_receipt->>'captureId';checks:=checks+1;
 assert private.replace_broker_read_credential(a,c,'zerodha_kite',2,'fixture-v2',repeat('c',24),repeat('d',34),expiry)='stored';
 assert private.record_revision_bound_broker_capture(approval,a,c,'FIXTURE1',2,e)->>'status'='denied';checks:=checks+1;
 assert private.record_revision_bound_broker_capture(approval,a,c,'FIXTURE1',3,e)->>'status'='already_recorded';checks:=checks+1;
 update private.broker_evidence_capture_approvals set enabled=false where id=approval;
 assert private.record_revision_bound_broker_capture(approval,a,c,'FIXTURE1',3,e)->>'status'='denied';checks:=checks+1;
 update private.broker_evidence_capture_approvals set enabled=true where id=approval;
 update private.broker_read_credentials set expires_at_ms=1 where connection_id=c;
 assert private.record_revision_bound_broker_capture(approval,a,c,'FIXTURE1',3,e)->>'status'='denied';checks:=checks+1;
 assert private.disable_broker_read_connection(a,c,'zerodha_kite')='disabled';
 assert private.record_revision_bound_broker_capture(approval,a,c,'FIXTURE1',4,e)->>'status'='denied';checks:=checks+1;
 assert (select count(*) from private.broker_evidence_captures)=1;checks:=checks+1;
 assert not exists(select 1 from unnest(array['anon','authenticated','service_role']) n where has_function_privilege(n,'private.record_revision_bound_broker_capture(uuid,uuid,uuid,text,bigint,jsonb)','EXECUTE'));checks:=checks+1;
 perform set_config('nivedge.revision_capture_checks',checks::text,true);
end;
$test$;
select current_setting('nivedge.revision_capture_checks')::int as revision_capture_assertions_passed;
rollback;
