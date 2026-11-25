-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Private normalized evidence capture. No activation, provider entitlement,
-- publication permission or runtime role grants. Rollback by default.
begin;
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
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); approval uuid:=gen_random_uuid(); other_approval uuid:=gen_random_uuid();
 e jsonb; r jsonb; first_receipt jsonb; stamp timestamptz:=clock_timestamp()-interval '1 second'; checks integer:=0;
begin
 insert into auth.users(id,raw_app_meta_data) values(a,'{"nivedge_development":true}'),(b,'{"nivedge_development":true}');
 insert into private.broker_evidence_capture_approvals(id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until,enabled)
 values(approval,a,c,'zerodha_kite','FIXTURE1','rollback-fixture-not-a-license',clock_timestamp()+interval '1 hour',true),
 (other_approval,a,c,'zerodha_kite','FIXTURE1','rollback-fixture-not-a-license',clock_timestamp()+interval '1 hour',true);
 e:=jsonb_build_object('methodologyVersion','kite-equity-daily-evidence-v1','provider','zerodha_kite',
 'scope',jsonb_build_object('ownerId',a,'connectionId',c,'tradingDate',(stamp at time zone 'Asia/Kolkata')::date,
 'sourceReference','rollback-fixture-capture','capturedAt',to_char(stamp at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
 'digest',repeat('a',64),'orders','[]'::jsonb,'trades','[]'::jsonb,'reconciliation','[]'::jsonb,'duplicateOrderRows',0,'duplicateTradeRows',0,
 'coverage','{"reportedFilledOrders":0,"quantityMatchedFilledOrders":0}'::jsonb,'sourceCoverage','unknown','publicPerformanceAllowed',false);
 r:=private.record_broker_evidence_capture(approval,a,c,'WRONG',e);
 assert r->>'status'='denied'; checks:=checks+1;
 r:=private.record_broker_evidence_capture(approval,b,c,'FIXTURE1',jsonb_set(e,'{scope,ownerId}',to_jsonb(b)));
 assert r->>'status'='denied';checks:=checks+1;
 begin perform private.record_broker_evidence_capture(approval,b,c,'FIXTURE1',e);raise exception 'owner injection accepted';exception when sqlstate '22023' then null;end;checks:=checks+1;
 begin perform private.record_broker_evidence_capture(approval,a,c,'FIXTURE1',e||'{"access_token":"disposable"}');raise exception 'extra raw field accepted';exception when sqlstate '22023' then null;end;checks:=checks+1;
 begin perform private.record_broker_evidence_capture(approval,a,c,'FIXTURE1',e||'{"publicPerformanceAllowed":true}');raise exception 'public promotion accepted';exception when sqlstate '22023' then null;end;checks:=checks+1;
 begin perform private.record_broker_evidence_capture(approval,a,c,'FIXTURE1',e||'{"reconciliation":[{}]}');raise exception 'inconsistent capture accepted';exception when sqlstate '22023' then null;end;checks:=checks+1;
 first_receipt:=private.record_broker_evidence_capture(approval,a,c,'FIXTURE1',e);
 assert first_receipt->>'status'='recorded'; checks:=checks+1;
 assert first_receipt->>'storageDigest'=encode(sha256(convert_to(e::text,'UTF8')),'hex');checks:=checks+1;
 r:=private.record_broker_evidence_capture(approval,a,c,'FIXTURE1',e);
 assert r->>'status'='already_recorded' and r->>'captureId'=first_receipt->>'captureId';checks:=checks+1;
 r:=private.record_broker_evidence_capture(approval,a,c,'FIXTURE1',e||'{"duplicateTradeRows":1}');
 assert r->>'status'='capture_conflict';checks:=checks+1;
 r:=private.record_broker_evidence_capture(other_approval,a,c,'FIXTURE1',e);
 assert r->>'status'='capture_conflict';checks:=checks+1;
 assert (select count(*) from private.broker_evidence_captures)=1;checks:=checks+1;
 update private.broker_evidence_capture_approvals set enabled=false where id=approval;
 assert private.record_broker_evidence_capture(approval,a,c,'FIXTURE1',e)->>'status'='denied';checks:=checks+1;
 update private.broker_evidence_capture_approvals set enabled=true,valid_until=clock_timestamp()-interval '1 second' where id=approval;
 assert private.record_broker_evidence_capture(approval,a,c,'FIXTURE1',e)->>'status'='denied';checks:=checks+1;
 update private.broker_evidence_capture_approvals set valid_until=clock_timestamp()+interval '1 hour' where id=approval;
 update auth.users set raw_app_meta_data='{}' where id=a;
 assert private.record_broker_evidence_capture(approval,a,c,'FIXTURE1',e)->>'status'='denied';checks:=checks+1;
 assert (select count(*) from pg_class where oid in('private.broker_evidence_capture_approvals'::regclass,'private.broker_evidence_captures'::regclass) and relrowsecurity)=2;checks:=checks+1;
 assert not exists(select 1 from unnest(array['anon','authenticated','service_role']) n where has_table_privilege(n,'private.broker_evidence_capture_approvals','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege(n,'private.broker_evidence_captures','SELECT,INSERT,UPDATE,DELETE') or has_function_privilege(n,'private.record_broker_evidence_capture(uuid,uuid,uuid,text,jsonb)','EXECUTE'));checks:=checks+1;
 delete from auth.users where id=a;
 assert (select count(*) from private.broker_evidence_captures)=0;checks:=checks+1;
 perform set_config('nivedge.capture_checks',checks::text,true);
end;
$test$;
select current_setting('nivedge.capture_checks')::int as capture_assertions_passed;
rollback;