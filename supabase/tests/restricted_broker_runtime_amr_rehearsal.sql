-- Run after promoted storage migration. Rollback removes all test data and temporary role membership.
do $setup$
declare t timestamptz:=clock_timestamp(); e jsonb;
begin
 insert into auth.users(id,raw_app_meta_data) values('71000000-0000-4000-8000-000000000001','{"nivedge_development":true}'),('71000000-0000-4000-8000-000000000002','{"nivedge_development":true}');
 insert into auth.sessions(id,user_id,created_at,updated_at,aal,not_after) values('71000000-0000-4000-8000-000000000003','71000000-0000-4000-8000-000000000001',t,t,'aal2',t+interval '1 hour'),('71000000-0000-4000-8000-000000000004','71000000-0000-4000-8000-000000000002',t,t,'aal2',t+interval '1 hour');
 insert into private.broker_read_connections(id,owner_id,provider_code,provider_account_id,enabled) values('71000000-0000-4000-8000-000000000005','71000000-0000-4000-8000-000000000001','zerodha_kite','FIXTURE1',true);
 insert into private.broker_evidence_capture_approvals(id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until,enabled) values('71000000-0000-4000-8000-000000000006','71000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000005','zerodha_kite','FIXTURE1','rollback-only-fixture',t+interval '1 hour',true);
 e:=jsonb_build_object('methodologyVersion','kite-equity-daily-evidence-v1','provider','zerodha_kite','scope',jsonb_build_object('ownerId','71000000-0000-4000-8000-000000000001','connectionId','71000000-0000-4000-8000-000000000005','tradingDate',(t at time zone 'Asia/Kolkata')::date,'sourceReference','runtime-fixture','capturedAt',to_char(t at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),'digest',repeat('a',64),'orders','[]'::jsonb,'trades','[]'::jsonb,'reconciliation','[]'::jsonb,'duplicateOrderRows',0,'duplicateTradeRows',0,'coverage','{"reportedFilledOrders":0,"quantityMatchedFilledOrders":0}'::jsonb,'sourceCoverage','unknown','publicPerformanceAllowed',false);
 perform set_config('nivedge.runtime_fixture_evidence',e::text,true);
 assert not exists(select 1 from unnest(array['anon','authenticated','service_role']) r where pg_has_role(r,'nivedge_broker_runtime','MEMBER'));
 assert not exists(select 1 from pg_roles where rolname='nivedge_broker_runtime' and (rolcanlogin or rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication));
end;$setup$;
grant nivedge_broker_runtime to current_user with set true;
set local role nivedge_broker_runtime;
do $test$
declare a uuid:='71000000-0000-4000-8000-000000000001';b uuid:='71000000-0000-4000-8000-000000000002';s uuid:='71000000-0000-4000-8000-000000000003';peer uuid:='71000000-0000-4000-8000-000000000004';c uuid:='71000000-0000-4000-8000-000000000005';ap uuid:='71000000-0000-4000-8000-000000000006';e jsonb:=current_setting('nivedge.runtime_fixture_evidence')::jsonb;claims jsonb;receipt jsonb;ms bigint:=floor(extract(epoch from clock_timestamp())*1000);d text:=repeat('a',64);checks integer:=0;
begin
 assert current_user='nivedge_broker_runtime';checks:=checks+1;
 assert not has_table_privilege(current_user,'private.broker_read_credentials','SELECT,INSERT,UPDATE,DELETE');checks:=checks+1;
 assert not has_table_privilege(current_user,'private.broker_evidence_captures','SELECT,INSERT,UPDATE,DELETE');checks:=checks+1;
 assert not has_function_privilege(current_user,'private.record_revision_bound_broker_capture(uuid,uuid,uuid,text,bigint,jsonb)','EXECUTE');checks:=checks+1;
 assert not has_function_privilege(current_user,'private.broker_runtime_session_ok(uuid,uuid)','EXECUTE');checks:=checks+1;
 perform set_config('request.jwt.claims','{}',true);
 assert not private.runtime_issue_broker_state(s,d,a,'zerodha_kite',ms,ms+300000);checks:=checks+1;
 claims:=jsonb_build_object('sub',a,'session_id',s,'aal','aal2','exp',ms/1000+3600,'app_metadata','{"nivedge_development":true}'::jsonb,'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',ms/1000)));
 perform set_config('request.jwt.claims',jsonb_set(claims,'{amr,0,timestamp}',to_jsonb(ms/1000-601))::text,true);
 assert not private.runtime_issue_broker_state(s,d,a,'zerodha_kite',ms,ms+300000);checks:=checks+1;
 -- Latest signed timestamp, not JSON array order, determines recent TOTP.
 perform set_config('request.jwt.claims',jsonb_set(claims,'{amr}',jsonb_build_array(jsonb_build_object('method','totp','timestamp',ms/1000-10),jsonb_build_object('method','password','timestamp',ms/1000)))::text,true);
 assert not private.runtime_issue_broker_state(s,d,a,'zerodha_kite',ms,ms+300000);checks:=checks+1;
 perform set_config('request.jwt.claims',jsonb_set(claims,'{amr}',jsonb_build_array(jsonb_build_object('method','password','timestamp',ms/1000-10),jsonb_build_object('method','totp','timestamp',ms/1000)))::text,true);
 assert private.runtime_issue_broker_state(s,repeat('b',64),a,'zerodha_kite',ms,ms+300000);checks:=checks+1;
 assert exists(select 1 from private.runtime_consume_broker_state(s,repeat('b',64),a,'zerodha_kite',ms));checks:=checks+1;
 perform set_config('request.jwt.claims',jsonb_set(claims,'{amr}',jsonb_build_array(jsonb_build_object('method','password','timestamp',ms/1000),jsonb_build_object('method','totp','timestamp',ms/1000)))::text,true);
 assert not private.runtime_issue_broker_state(peer,d,a,'zerodha_kite',ms,ms+300000);checks:=checks+1;
 assert private.runtime_issue_broker_state(s,d,a,'zerodha_kite',ms,ms+300000);checks:=checks+1;
 assert not exists(select 1 from private.runtime_consume_broker_state(s,d,a,'upstox',ms));checks:=checks+1;
 assert exists(select 1 from private.runtime_consume_broker_state(s,d,a,'zerodha_kite',ms));checks:=checks+1;
 assert not exists(select 1 from private.runtime_consume_broker_state(s,d,a,'zerodha_kite',ms));checks:=checks+1;
 assert private.runtime_replace_broker_credential(s,b,c,'zerodha_kite',1,'fixture-v1',repeat('a',24),repeat('b',34),ms+60000)='denied';checks:=checks+1;
 assert private.runtime_replace_broker_credential(s,a,c,'zerodha_kite',1,'fixture-v1',repeat('a',24),repeat('b',34),ms+60000)='stored';checks:=checks+1;
 assert exists(select 1 from private.runtime_read_broker_credential(s,a,c,'zerodha_kite') where revision='2');checks:=checks+1;
 assert not exists(select 1 from private.runtime_read_broker_credential(s,b,c,'zerodha_kite'));checks:=checks+1;
 assert private.runtime_record_broker_capture(s,ap,a,c,'FIXTURE1',1,e)->>'status'='denied';checks:=checks+1;
 receipt:=private.runtime_record_broker_capture(s,ap,a,c,'FIXTURE1',2,e);
 assert receipt->>'status'='recorded';checks:=checks+1;
 assert exists(select 1 from private.runtime_recover_broker_capture(s,ap,a,c,'FIXTURE1',2,e) r where r."captureId"=receipt->>'captureId' and r."storageDigest"=receipt->>'storageDigest');checks:=checks+1;
 assert not exists(select 1 from private.runtime_recover_broker_capture(s,ap,a,c,'WRONG',2,e));checks:=checks+1;
 assert not exists(select 1 from private.runtime_recover_broker_capture(s,ap,a,c,'FIXTURE1',1,e));checks:=checks+1;
 assert not exists(select 1 from private.runtime_recover_broker_capture(s,ap,a,c,'FIXTURE1',2,jsonb_set(e,'{digest}',to_jsonb(repeat('c',64)))));checks:=checks+1;
 assert private.runtime_disable_broker_connection(s,b,c,'zerodha_kite')='denied';checks:=checks+1;
 assert private.runtime_disable_broker_connection(s,a,c,'zerodha_kite')='disabled';checks:=checks+1;
 assert not exists(select 1 from private.runtime_read_broker_credential(s,a,c,'zerodha_kite'));checks:=checks+1;
 assert not exists(select 1 from private.runtime_recover_broker_capture(s,ap,a,c,'FIXTURE1',2,e));checks:=checks+1;
 perform set_config('nivedge.runtime_boundary_checks',checks::text,true);
end;$test$;
reset role;
do $finish$
begin
 assert (select count(*) from private.broker_evidence_captures)=1;
 assert (select count(*) from private.broker_read_credentials)=0;
 assert (select count(*) from private.broker_authorization_states)=0;
 assert current_setting('nivedge.runtime_boundary_checks')::int=29;
 assert not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join unnest(array['anon','authenticated','service_role']) r where n.nspname='private' and p.proname like 'runtime_%broker%' and has_function_privilege(r,p.oid,'EXECUTE'));
end;$finish$;
select current_setting('nivedge.runtime_boundary_checks')::int as restricted_runtime_assertions;
rollback;
