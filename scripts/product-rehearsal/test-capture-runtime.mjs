import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sql} from "./fixtures.mjs";
// The reviewed migration already created the storage tables. Only the disposable role wrapper is a rollback draft.
const files=["010_fixture_capture_runtime_boundary.sql"];
const drafts=files.map(name=>{
 const source=readFileSync("supabase/drafts/"+name,"utf8");
 assert.ok(source.includes("NOT AN EXECUTABLE MIGRATION")&&source.trim().endsWith("rollback;"));
 return source.replace(/^begin;\s*$/m,"").replace(/rollback;\s*$/,"");
});
const check=`do $setup$
declare expiry bigint:=floor(extract(epoch from clock_timestamp())*1000)+60000; stamp timestamptz:=clock_timestamp()-interval '1 second'; e jsonb;
begin
 insert into auth.users(id,raw_app_meta_data) values('70000000-0000-4000-8000-000000000001','{"nivedge_development":true}'),('70000000-0000-4000-8000-000000000002','{"nivedge_development":true}');
 insert into auth.sessions(id,user_id,created_at,updated_at,aal,not_after) values('70000000-0000-4000-8000-000000000003','70000000-0000-4000-8000-000000000001',now(),now(),'aal2',clock_timestamp()+interval '1 hour'),
 ('70000000-0000-4000-8000-000000000004','70000000-0000-4000-8000-000000000002',now(),now(),'aal2',clock_timestamp()+interval '1 hour'),
 ('70000000-0000-4000-8000-000000000005','70000000-0000-4000-8000-000000000001',now(),now(),'aal1',clock_timestamp()+interval '1 hour'),
 ('70000000-0000-4000-8000-000000000006','70000000-0000-4000-8000-000000000001',now(),now(),'aal2',clock_timestamp()-interval '1 second');
 insert into private.broker_read_connections(id,owner_id,provider_code,provider_account_id,enabled) values('70000000-0000-4000-8000-000000000007','70000000-0000-4000-8000-000000000001','zerodha_kite','FIXTURE1',true);
 insert into private.broker_evidence_capture_approvals(id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until,enabled)
 values('70000000-0000-4000-8000-000000000008','70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000007','zerodha_kite','FIXTURE1','local-fixture-not-a-license',clock_timestamp()+interval '1 hour',true);
 assert private.replace_broker_read_credential('70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000007','zerodha_kite',1,'fixture-v1',repeat('a',24),repeat('b',34),expiry)='stored';
 e:=jsonb_build_object('methodologyVersion','kite-equity-daily-evidence-v1','provider','zerodha_kite',
 'scope',jsonb_build_object('ownerId','70000000-0000-4000-8000-000000000001','connectionId','70000000-0000-4000-8000-000000000007','tradingDate',(stamp at time zone 'Asia/Kolkata')::date,
 'sourceReference','local-role-fixture','capturedAt',to_char(stamp at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
 'digest',repeat('a',64),'orders','[]'::jsonb,'trades','[]'::jsonb,'reconciliation','[]'::jsonb,'duplicateOrderRows',0,'duplicateTradeRows',0,'coverage','{"reportedFilledOrders":0,"quantityMatchedFilledOrders":0}'::jsonb,'sourceCoverage','unknown','publicPerformanceAllowed',false);
 perform set_config('nivedge.local_capture_fixture',e::text,true);
 assert not exists(select 1 from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,'private.fixture_record_session_bound_capture(uuid,uuid,uuid,uuid,text,bigint,jsonb)','EXECUTE') or pg_has_role(r,'nivedge_fixture_capture_runtime','MEMBER'));
end;
$setup$;
-- PG17 role creator gets ADMIN but not SET by default. Give only the local
-- rehearsal connection temporary SET membership inside the rollback transaction.
grant nivedge_fixture_capture_runtime to current_user with set true;
set local role nivedge_fixture_capture_runtime;
do $runtime$
declare
 a uuid:='70000000-0000-4000-8000-000000000001'; b uuid:='70000000-0000-4000-8000-000000000002';
 s uuid:='70000000-0000-4000-8000-000000000003'; peer_session uuid:='70000000-0000-4000-8000-000000000004';
 weak_session uuid:='70000000-0000-4000-8000-000000000005'; expired_session uuid:='70000000-0000-4000-8000-000000000006';
 c uuid:='70000000-0000-4000-8000-000000000007'; ap uuid:='70000000-0000-4000-8000-000000000008';
 e jsonb:=current_setting('nivedge.local_capture_fixture')::jsonb; r jsonb; first_receipt jsonb; checks integer:=0;
begin
 assert current_user='nivedge_fixture_capture_runtime';checks:=checks+1;
 assert not has_table_privilege(current_user,'private.broker_read_credentials','SELECT,INSERT,UPDATE,DELETE');checks:=checks+1;
 assert not has_table_privilege(current_user,'private.broker_evidence_captures','SELECT,INSERT,UPDATE,DELETE');checks:=checks+1;
 assert not has_function_privilege(current_user,'private.record_broker_evidence_capture(uuid,uuid,uuid,text,jsonb)','EXECUTE');checks:=checks+1;
 assert not has_function_privilege(current_user,'private.record_revision_bound_broker_capture(uuid,uuid,uuid,text,bigint,jsonb)','EXECUTE');checks:=checks+1;
 begin perform private.record_broker_evidence_capture(ap,a,c,'FIXTURE1',e);raise exception 'Direct write unexpectedly callable';exception when insufficient_privilege then null;end;checks:=checks+1;
 begin perform 1 from private.broker_read_credentials;raise exception 'Direct credential read unexpectedly callable';exception when insufficient_privilege then null;end;checks:=checks+1;
 perform set_config('request.jwt.claims','{}',true);
 assert private.fixture_record_session_bound_capture(s,ap,a,c,'FIXTURE1',2,e)->>'status'='denied';checks:=checks+1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'session_id',peer_session,'aal','aal2')::text,true);
 assert private.fixture_record_session_bound_capture(s,ap,a,c,'FIXTURE1',2,e)->>'status'='denied';checks:=checks+1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',s,'aal','aal1')::text,true);
 assert private.fixture_record_session_bound_capture(s,ap,a,c,'FIXTURE1',2,e)->>'status'='denied';checks:=checks+1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',peer_session,'aal','aal2')::text,true);
 assert private.fixture_record_session_bound_capture(peer_session,ap,a,c,'FIXTURE1',2,e)->>'status'='denied';checks:=checks+1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',weak_session,'aal','aal2')::text,true);
 assert private.fixture_record_session_bound_capture(weak_session,ap,a,c,'FIXTURE1',2,e)->>'status'='denied';checks:=checks+1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',expired_session,'aal','aal2')::text,true);
 assert private.fixture_record_session_bound_capture(expired_session,ap,a,c,'FIXTURE1',2,e)->>'status'='denied';checks:=checks+1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',s,'aal','aal2')::text,true);
 assert private.fixture_record_session_bound_capture(s,ap,a,c,'FIXTURE1',1,e)->>'status'='denied';checks:=checks+1;
 assert private.fixture_record_session_bound_capture(s,ap,a,c,'WRONG',2,e)->>'status'='denied';checks:=checks+1;
 first_receipt:=private.fixture_record_session_bound_capture(s,ap,a,c,'FIXTURE1',2,e);
 assert first_receipt->>'status'='recorded';checks:=checks+1;
 r:=private.fixture_record_session_bound_capture(s,ap,a,c,'FIXTURE1',2,e);
 assert r->>'status'='already_recorded' and r->>'captureId'=first_receipt->>'captureId';checks:=checks+1;
 perform set_config('nivedge.runtime_capture_checks',checks::text,true);
end;
$runtime$;
reset role;
do $finish$
begin
 assert (select count(*) from private.broker_evidence_captures)=1;
 assert current_setting('nivedge.runtime_capture_checks')::int=17;
end;
$finish$;
select current_setting('nivedge.runtime_capture_checks')::int;
rollback;
`;
assert.equal(sql("begin;\n"+drafts.join("\n")+check),"17");
assert.equal(sql("select (to_regrole('nivedge_fixture_capture_runtime') is null and to_regprocedure('private.fixture_record_session_bound_capture(uuid,uuid,uuid,uuid,text,bigint,jsonb)') is null and (select count(*) from private.broker_evidence_captures)=0 and (select count(*) from private.broker_read_credentials)=0 and (select count(*) from auth.users)=0)::text;"),"true");
console.log("Disposable session-bound capture runtime: 17 privilege/owner/session/revision/replay assertions passed; role and synthetic rows rolled back; promoted storage retained.");
