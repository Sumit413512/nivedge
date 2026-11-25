begin;
do $test$
declare u uuid:=gen_random_uuid();s uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();c uuid:=gen_random_uuid(); ap uuid:=gen_random_uuid();t bigint:=floor(extract(epoch from clock_timestamp())*1000);r jsonb; checks integer:=0;
begin
 insert into auth.users(id,raw_app_meta_data) values(u,'{"nivedge_development":true}');
 insert into auth.sessions(id,user_id,created_at,updated_at,aal) values(s,u,now(),now(),'aal2');
 insert into private.broker_authorization_states(digest,user_id,session_id,provider_code,issued_at_ms,expires_at_ms)
 values(repeat('a',64),u,s,'zerodha_kite',t-600000,t-300000),(repeat('b',64),u,s,'zerodha_kite',t-400000,t-100000),(repeat('c',64),u,s,'zerodha_kite',t,t+300000);
 insert into private.broker_read_connections(id,owner_id,provider_code,provider_account_id,enabled) values(a,u,'zerodha_kite','FIXTURE1',true),(b,u,'zerodha_kite','FIXTURE2',true),(c,u,'zerodha_kite','FIXTURE3',true);
 insert into private.broker_read_credentials(connection_id,owner_id,provider_code,key_version,nonce_hex,ciphertext_hex,expires_at_ms)
 values(a,u,'zerodha_kite','fixture-v1',repeat('a',24),repeat('b',34),t-2000),(b,u,'zerodha_kite','fixture-v1',repeat('a',24),repeat('b',34),t-1000),(c,u,'zerodha_kite','fixture-v1',repeat('a',24),repeat('b',34),t+300000);
 insert into private.broker_evidence_capture_approvals(id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until,enabled)
 values(ap,u,a,'zerodha_kite','FIXTURE1','synthetic',now()-interval '1 hour',true);
 begin perform private.cleanup_expired_broker_material(0);raise exception 'invalid accepted';exception when sqlstate '22023' then checks:=checks+1;end;
 begin perform private.cleanup_expired_broker_material(501);raise exception 'invalid accepted';exception when sqlstate '22023' then checks:=checks+1;end;
 begin perform private.cleanup_expired_broker_material(null);raise exception 'invalid accepted';exception when sqlstate '22023' then checks:=checks+1;end;
 r:=private.cleanup_expired_broker_material(1);
 assert r='{"expiredStatesRemoved":1,"expiredCredentialsRemoved":1}'::jsonb;checks:=checks+1;
 assert not exists(select 1 from private.broker_authorization_states where digest=repeat('a',64));checks:=checks+1;
 assert not exists(select 1 from private.broker_read_credentials where connection_id=a);checks:=checks+1;
 assert (select revision from private.broker_read_connections where id=a)=2;checks:=checks+1;
 assert (select revision from private.broker_read_connections where id=b)=1;checks:=checks+1;
 r:=private.cleanup_expired_broker_material(500);
 assert r='{"expiredStatesRemoved":1,"expiredCredentialsRemoved":1}'::jsonb;checks:=checks+1;
 assert exists(select 1 from private.broker_authorization_states where digest=repeat('c',64));checks:=checks+1;
 assert exists(select 1 from private.broker_read_credentials where connection_id=c);checks:=checks+1;
 assert (select revision from private.broker_read_connections where id=b)=2;checks:=checks+1;
 assert (select revision from private.broker_read_connections where id=c)=1;checks:=checks+1;
 assert exists(select 1 from private.broker_evidence_capture_approvals where id=ap);checks:=checks+1;
 assert (select count(*) from private.broker_read_connections where owner_id=u)=3;checks:=checks+1;
 assert private.cleanup_expired_broker_material(500)='{"expiredStatesRemoved":0,"expiredCredentialsRemoved":0}'::jsonb;checks:=checks+1;
 assert not exists(select 1 from unnest(array['anon','authenticated','service_role','nivedge_broker_runtime']) as roles(role_name) where has_function_privilege(role_name,'private.cleanup_expired_broker_material(integer)','EXECUTE'));checks:=checks+1;
 perform set_config('nivedge.maintenance_checks',checks::text,true);
end;$test$;
select current_setting('nivedge.maintenance_checks')::int as maintenance_assertions;
rollback;
