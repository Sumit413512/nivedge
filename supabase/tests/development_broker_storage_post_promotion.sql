begin;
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
