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


savepoint case0;
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
  sa uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid(); sc uuid:=gen_random_uuid();
  d text:=repeat('a',64); d2 text:=repeat('b',64); d3 text:=repeat('c',64); d4 text:=repeat('d',64);
  ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
  checks integer:=0;
begin
  insert into auth.users(id,raw_app_meta_data) values(a,'{"nivedge_development":true}'),(b,'{"nivedge_development":true}'),(c,'{}');
  insert into auth.sessions(id,user_id,created_at,updated_at) values(sa,a,now(),now()),(sb,b,now(),now()),(sc,c,now(),now());
  if not private.issue_broker_authorization_state(d,a,sa,'zerodha_kite',ms,ms+300000) then raise exception 'issue failed';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d,a,sa,'zerodha_kite',ms,ms+300000) then raise exception 'duplicate state';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d2,b,sa,'zerodha_kite',ms,ms+300000) then raise exception 'wrong session owner';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d2,c,sc,'zerodha_kite',ms,ms+300000) then raise exception 'unapproved user';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d2,a,sa,'zerodha_kite',ms-20000,ms+280000) then raise exception 'old clock accepted';end if;checks:=checks+1;
  if exists(select 1 from private.consume_broker_authorization_state(d,b,sb,'zerodha_kite',ms)) then raise exception 'wrong owner consume';end if;checks:=checks+1;
  if exists(select 1 from private.consume_broker_authorization_state(d,a,sa,'upstox',ms)) then raise exception 'wrong provider consume';end if;checks:=checks+1;
  if not exists(select 1 from private.consume_broker_authorization_state(d,a,sa,'zerodha_kite',ms) r where r.digest=d and r."userId"=a::text and r."sessionId"=sa::text and r."issuedAtMs"=ms::text) then raise exception 'consume failed';end if;checks:=checks+1;
  if exists(select 1 from private.consume_broker_authorization_state(d,a,sa,'zerodha_kite',ms)) then raise exception 'replay accepted';end if;checks:=checks+1;
  insert into private.broker_authorization_states values(d2,a,sa,'zerodha_kite',ms-300001,ms-1);
  if exists(select 1 from private.consume_broker_authorization_state(d2,a,sa,'zerodha_kite',ms)) then raise exception 'expired state accepted';end if;checks:=checks+1;
  if not private.issue_broker_authorization_state(d3,a,sa,'zerodha_kite',ms,ms+300000) then raise exception 'second issue failed';end if;
  update auth.users set raw_app_meta_data='{}' where id=a;
  if exists(select 1 from private.consume_broker_authorization_state(d3,a,sa,'zerodha_kite',ms)) then raise exception 'revoked approval accepted';end if;checks:=checks+1;
  update auth.users set raw_app_meta_data='{"nivedge_development":true}' where id=a;
  update auth.sessions set not_after=now()-interval '1 second' where id=sa;
  if exists(select 1 from private.consume_broker_authorization_state(d3,a,sa,'zerodha_kite',ms)) then raise exception 'expired session accepted';end if;checks:=checks+1;
  delete from auth.sessions where id=sa;
  if exists(select 1 from private.broker_authorization_states where session_id=sa) then raise exception 'session deletion did not remove state';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d4,a,sa,'zerodha_kite',ms,ms+300000) then raise exception 'deleted session accepted';end if;checks:=checks+1;
  if not (select relrowsecurity from pg_class where oid='private.broker_authorization_states'::regclass) then raise exception 'RLS missing';end if;checks:=checks+1;
  if exists(select 1 from unnest(array['anon','authenticated','service_role']) role_name where has_table_privilege(role_name,'private.broker_authorization_states','SELECT,INSERT,UPDATE,DELETE') or has_function_privilege(role_name,'private.issue_broker_authorization_state(text,uuid,uuid,text,bigint,bigint)','EXECUTE') or has_function_privilege(role_name,'private.consume_broker_authorization_state(text,uuid,uuid,text,bigint)','EXECUTE')) then raise exception 'client privilege exposed';end if;checks:=checks+1;
  perform set_config('nivedge.broker_state_checks',checks::text,true);
end;
$test$;
select current_setting('nivedge.broker_state_checks')::int as broker_state_assertions_passed;
rollback to savepoint case0;
release savepoint case0;
savepoint case1;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); expiry bigint:=floor(extract(epoch from clock_timestamp())*1000)+60000; checks integer:=0;
begin
 insert into auth.users(id,raw_app_meta_data) values(a,'{"nivedge_development":true}'),(b,'{"nivedge_development":true}');
 insert into private.broker_read_connections(id,owner_id,provider_code,provider_account_id,enabled) values(c,a,'zerodha_kite','FIXTURE',false);
 assert private.replace_broker_read_credential(a,c,'zerodha_kite',1,'fixture-v1',repeat('a',24),repeat('b',34),expiry)='denied';checks:=checks+1;
 update private.broker_read_connections set enabled=true where id=c;
 assert private.replace_broker_read_credential(b,c,'zerodha_kite',1,'fixture-v1',repeat('a',24),repeat('b',34),expiry)='denied';checks:=checks+1;
 assert private.replace_broker_read_credential(a,c,'upstox',1,'fixture-v1',repeat('a',24),repeat('b',34),expiry)='denied';checks:=checks+1;
 assert private.replace_broker_read_credential(a,c,'zerodha_kite',1,'fixture-v1',repeat('a',24),repeat('b',34),expiry-120000)='denied';checks:=checks+1;
 assert private.replace_broker_read_credential(a,c,'zerodha_kite',1,'fixture-v1',repeat('a',24),repeat('b',34),expiry)='stored';checks:=checks+1;
 assert exists(select 1 from private.read_broker_read_credential(a,c,'zerodha_kite') r where r."keyVersion"='fixture-v1' and r."ciphertextHex"=repeat('b',34) and r.revision='2');checks:=checks+1;
 assert not exists(select 1 from private.read_broker_read_credential(b,c,'zerodha_kite'));checks:=checks+1;
 assert not exists(select 1 from private.read_broker_read_credential(a,c,'upstox'));checks:=checks+1;
 assert private.replace_broker_read_credential(a,c,'zerodha_kite',1,'fixture-v2',repeat('c',24),repeat('d',34),expiry)='conflict';checks:=checks+1;
 begin perform private.replace_broker_read_credential(a,c,'zerodha_kite',2,'fixture-v2','bad',repeat('d',34),expiry);raise exception 'malformed nonce accepted';exception when check_violation then null;end;checks:=checks+1;
 begin perform private.replace_broker_read_credential(a,c,'zerodha_kite',2,'fixture-v2',repeat('c',24),'plaintext-fixture',expiry);raise exception 'nonhex ciphertext accepted';exception when check_violation then null;end;checks:=checks+1;
 assert private.replace_broker_read_credential(a,c,'zerodha_kite',2,'fixture-v2',repeat('c',24),repeat('d',34),expiry)='stored';checks:=checks+1;
 assert exists(select 1 from private.read_broker_read_credential(a,c,'zerodha_kite') r where r."keyVersion"='fixture-v2' and r."ciphertextHex"=repeat('d',34) and r.revision='3');checks:=checks+1;
 update auth.users set raw_app_meta_data='{}' where id=a;
 assert not exists(select 1 from private.read_broker_read_credential(a,c,'zerodha_kite'));checks:=checks+1;
 assert private.replace_broker_read_credential(a,c,'zerodha_kite',3,'fixture-v3',repeat('e',24),repeat('f',34),expiry)='denied';checks:=checks+1;
 update auth.users set raw_app_meta_data='{"nivedge_development":true}' where id=a;
 update private.broker_read_credentials set expires_at_ms=1 where connection_id=c;
 assert not exists(select 1 from private.read_broker_read_credential(a,c,'zerodha_kite'));checks:=checks+1;
 assert private.disable_broker_read_connection(b,c,'zerodha_kite')='denied';checks:=checks+1;
 assert private.disable_broker_read_connection(a,c,'zerodha_kite')='disabled';checks:=checks+1;
 assert not exists(select 1 from private.broker_read_credentials where connection_id=c);checks:=checks+1;
 assert private.disable_broker_read_connection(a,c,'zerodha_kite')='already_disabled';checks:=checks+1;
 assert private.replace_broker_read_credential(a,c,'zerodha_kite',4,'fixture-v3',repeat('e',24),repeat('f',34),expiry)='denied';checks:=checks+1;
 assert (select count(*) from pg_class where oid in('private.broker_read_connections'::regclass,'private.broker_read_credentials'::regclass) and relrowsecurity)=2;checks:=checks+1;
 assert not exists(select 1 from unnest(array['anon','authenticated','service_role']) n where has_table_privilege(n,'private.broker_read_connections','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege(n,'private.broker_read_credentials','SELECT,INSERT,UPDATE,DELETE') or has_function_privilege(n,'private.replace_broker_read_credential(uuid,uuid,text,bigint,text,text,text,bigint)','EXECUTE') or has_function_privilege(n,'private.read_broker_read_credential(uuid,uuid,text)','EXECUTE') or has_function_privilege(n,'private.disable_broker_read_connection(uuid,uuid,text)','EXECUTE'));checks:=checks+1;
 delete from auth.users where id=a;assert not exists(select 1 from private.broker_read_connections where id=c);checks:=checks+1;
 perform set_config('nivedge.credential_checks',checks::text,true);
end;
$test$;
select current_setting('nivedge.credential_checks')::int as credential_assertions_passed;
rollback to savepoint case1;
release savepoint case1;
savepoint case2;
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
rollback to savepoint case2;
release savepoint case2;
savepoint case3;
do $scope$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); ap uuid:=gen_random_uuid();
begin
 insert into auth.users(id,raw_app_meta_data) values(a,'{"nivedge_development":true}'),(b,'{"nivedge_development":true}');
 insert into private.broker_read_connections(id,owner_id,provider_code,provider_account_id) values(c,a,'zerodha_kite','FIXTURE1');
 assert not (select enabled from private.broker_read_connections where id=c);
 begin
 insert into private.broker_evidence_capture_approvals(id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until)
 values(ap,a,c,'zerodha_kite','WRONG','fixture',now()+interval '1 hour');
 raise exception 'mismatched account allowed'; exception when foreign_key_violation then null;end;
 begin
 insert into private.broker_evidence_capture_approvals(id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until)
 values(ap,b,c,'zerodha_kite','FIXTURE1','fixture',now()+interval '1 hour');
 raise exception 'mismatched owner allowed'; exception when foreign_key_violation then null;end;
 begin update private.broker_read_connections set provider_account_id='WRONG' where id=c;
 raise exception 'identity update allowed'; exception when sqlstate '22023' then null;end;
 insert into private.broker_evidence_capture_approvals(id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until)
 values(ap,a,c,'zerodha_kite','FIXTURE1','fixture',now()+interval '1 hour');
 assert not (select enabled from private.broker_evidence_capture_approvals where id=ap);
 assert not exists(select 1 from pg_class t join pg_namespace n on n.oid=t.relnamespace cross join unnest(array['anon','authenticated','service_role']) r
 where n.nspname='private' and t.relkind='r' and t.relname like 'broker_%' and (not t.relrowsecurity or has_table_privilege(r,t.oid,'SELECT,INSERT,UPDATE,DELETE')));
 assert not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join unnest(array['anon','authenticated','service_role']) r
 where n.nspname='private' and (p.proname like '%broker_%') and has_function_privilege(r,p.oid,'EXECUTE'));
 perform set_config('nivedge.broker_scope_checks','7',true);
end;
$scope$;
select current_setting('nivedge.broker_scope_checks')::int as broker_scope_assertions_passed;
rollback to savepoint case3;
release savepoint case3;
rollback;
