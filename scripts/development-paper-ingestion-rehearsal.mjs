import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [project,path]=process.argv.slice(2);assert.equal(project,'pnnnujpxugsuiqmcatcz');assert.ok(path);
// Requires the three marked disposable HTTP accounts/source; every change rolls back.
const sql=`begin;
insert into private.paper_source_versions(id,opportunity_id,version_number,expert_profile_id,setup_snapshot)
select '72000000-0000-4000-8000-000000000001',opportunity_id,2,expert_profile_id,
setup_snapshot||'{"direction":"short","opportunityVersionId":"72000000-0000-4000-8000-000000000001","opportunityVersionNumber":2}'::jsonb
from private.paper_source_versions where id='60000000-0000-4000-8000-000000000006';
do $test$
declare scenario text; actor uuid:='60000000-0000-4000-8000-000000000001'; rq uuid; approval uuid; entry_key uuid; exit_key uuid;
  source uuid; instrument jsonb; q jsonb; entry_q jsonb; result jsonb; before_open jsonb; expected_reason text;
  checks integer:=0; is_short boolean; last_price double precision; bid double precision; ask double precision;
begin
assert exists(select 1 from auth.users where id=actor and raw_app_meta_data->>'fixture'='nivedge-m006-http');
select setup_snapshot->'instrument' into instrument from private.paper_source_versions where id='60000000-0000-4000-8000-000000000006';
foreach scenario in array array['long_target','long_stop','short_target','short_stop','waiting','missing_bid','missing_ask','stale','future','disabled','expired','out_of_order','audit_failure'] loop
  rq:=gen_random_uuid(); approval:=gen_random_uuid(); entry_key:=gen_random_uuid(); exit_key:=gen_random_uuid();
  is_short:=scenario in ('short_target','short_stop','missing_ask');
  source:=case when is_short then '72000000-0000-4000-8000-000000000001'::uuid else '60000000-0000-4000-8000-000000000006'::uuid end;
  insert into private.development_paper_feed_approvals(id,user_id,instrument,provider_reference,rights_reference,evidence_kind,valid_until,enabled,policy_reference,slippage_bps,fixed_charge,turnover_charge_bps)
    values(approval,actor,instrument,'fixture-ingestion-not-live','fixture-rights-not-a-license','fixture',clock_timestamp()+interval '1 hour',true,'fixture-friction-v1',10,2,5);
  result:=private.apply_development_paper(actor,'create',rq,gen_random_uuid(),null,jsonb_build_object('sourceVersionId',source,'side',case when is_short then 'sell' else 'buy' end,'quantity',50,'expiresAt',clock_timestamp()+interval '1 hour'));
  assert result->>'status'='applied'; checks:=checks+1;
  result:=private.apply_development_paper(actor,'prepare',rq,gen_random_uuid(),1,'{}'); assert result->>'status'='applied'; checks:=checks+1;
  entry_q:=jsonb_build_object('id',entry_key,'userId',actor,'requestId',rq,'approvalId',approval,'phase','entry','instrument',instrument,
    'observedAt',to_char(date_trunc('milliseconds',clock_timestamp()) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'lastPrice',100,'bid',99,'ask',100);
  assert private.ingest_development_paper_quote(entry_q)->>'status'='ingested'; checks:=checks+1;
  assert private.ingest_development_paper_quote(entry_q)->>'status'='already_ingested'; checks:=checks+1;
  begin perform private.ingest_development_paper_quote(entry_q||'{"lastPrice":1}'::jsonb);raise exception 'Changed quote replay accepted';exception when sqlstate '22023' then null;end;checks:=checks+1;
  result:=private.apply_development_paper(actor,'open',rq,gen_random_uuid(),2,jsonb_build_object('stopLoss',case when is_short then 110 else 90 end,'target',case when is_short then 80 else 120 end));
  assert result->>'status'='applied'; checks:=checks+1; before_open:=result->'trading';
  update private.development_paper_feed_approvals set slippage_bps=20,fixed_charge=3 where id=approval;
  if scenario='out_of_order' then perform pg_sleep(0.01); end if;
  expected_reason:=case when scenario in ('long_target','short_target') then 'target' when scenario in ('long_stop','short_stop') then 'stop_loss' else null end;
  last_price:=case when scenario in ('short_target','missing_ask') then 79 when scenario='short_stop' then 111 when scenario='long_stop' then 89 when scenario in ('long_target','missing_bid','audit_failure') then 121 else 101 end;
  bid:=case when scenario='missing_bid' then null else last_price-1 end;ask:=case when scenario='missing_ask' then null else last_price+1 end;
  q:=jsonb_build_object('id',exit_key,'userId',actor,'requestId',rq,'approvalId',approval,'phase','exit','instrument',instrument,
    'observedAt',to_char(date_trunc('milliseconds',clock_timestamp()) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'lastPrice',last_price,'bid',bid,'ask',ask);
  if scenario in ('stale','future') then q:=q||jsonb_build_object('observedAt',to_char((clock_timestamp()+case when scenario='stale' then interval '-31 seconds' else interval '1 hour' end) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
    begin perform private.ingest_development_paper_quote(q);raise exception 'Non-fresh quote accepted';exception when sqlstate '22023' then null;end;checks:=checks+1;
  elsif scenario in ('disabled','expired') then
    update private.development_paper_feed_approvals set enabled=scenario<>'disabled',valid_until=case when scenario='expired' then clock_timestamp()-interval '1 second' else valid_until end where id=approval;
    begin perform private.ingest_development_paper_quote(q);raise exception 'Revoked rights accepted';exception when insufficient_privilege then null;end;checks:=checks+1;
  elsif scenario='audit_failure' then
    insert into private.development_paper_audit(user_id,mutation_id,request_id,operation,result_revision) values(actor,exit_key,rq,'auto_close',99);
    begin perform private.ingest_development_paper_quote(q);raise exception 'Audit failure was ignored';exception when unique_violation then null;end;checks:=checks+1;
    assert not exists(select 1 from private.development_paper_quotes where id=exit_key);checks:=checks+1;
    assert not exists(select 1 from private.development_paper_receipts where user_id=actor and mutation_id=exit_key);checks:=checks+1;
    assert (select count(*) from private.development_paper_ledger where user_id=actor and request_id=rq)=1;checks:=checks+1;
  else
    assert private.ingest_development_paper_quote(q)->>'status'='ingested';checks:=checks+1;
    assert private.ingest_development_paper_quote(q)->>'status'='already_ingested';checks:=checks+1;
    if scenario='out_of_order' then
      -- Both observations follow the open; the older trigger cannot override the newer non-trigger quote.
      q:=q||jsonb_build_object('id',gen_random_uuid(),'observedAt',to_char(((q->>'observedAt')::timestamptz-interval '1 millisecond') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'lastPrice',121,'bid',120,'ask',122);
      assert (q->>'observedAt')::timestamptz>(before_open#>>'{position,openedAt}')::timestamptz;checks:=checks+1;
      assert private.ingest_development_paper_quote(q)->>'status'='ingested';checks:=checks+1;
    end if;
  end if;
  select jsonb_build_object('request',r.request,'position',r.position,'revision',r.revision) into result from private.development_paper_records r where r.user_id=actor and r.request_id=rq;
  if expected_reason is null then assert result=before_open;checks:=checks+1;
    assert (select count(*) from private.development_paper_fills where user_id=actor and request_id=rq)=1;checks:=checks+1;
  else assert result#>>'{request,status}'='completed';checks:=checks+1;
    assert result#>>'{position,exitReason}'=expected_reason;checks:=checks+1;
    assert (result->>'revision')::int=4;checks:=checks+1;
    assert (select count(*) from private.development_paper_fills where user_id=actor and request_id=rq)=2;checks:=checks+1;
    assert (select count(*) from private.development_paper_ledger where user_id=actor and request_id=rq)=3;checks:=checks+1;
    assert (select count(*) from private.development_paper_audit where user_id=actor and request_id=rq and operation='auto_close')=1;checks:=checks+1;
    assert abs((result#>>'{position,exitPrice}')::double precision-(case when is_short then ask*1.002 else bid*0.998 end))<1e-9;checks:=checks+1;
  end if;
end loop;
raise notice 'Ingestion/automatic exit assertions passed: %',checks;
perform set_config('nivedge.rehearsal_assertions',checks::text,true);
end $test$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ begin
begin perform private.apply_development_paper(null,'auto_close',null,null,null,'{}');raise exception 'Client core access accepted';exception when insufficient_privilege then null;end;
begin perform private.ingest_development_paper_quote('{}');raise exception 'Client ingestion accepted';exception when insufficient_privilege then null;end;
begin perform public.mutate_development_paper('auto_close',gen_random_uuid(),gen_random_uuid(),1,'{}');raise exception 'Client automatic operation accepted';exception when sqlstate '22023' then null;end;
assert jsonb_array_length(public.read_development_paper_portfolio()->'quotes')>0;
end $$;
reset role;
select current_setting('nivedge.rehearsal_assertions')::int as scenario_assertions_passed,4 as client_and_snapshot_assertions_passed;
rollback;`;
writeFileSync(path,sql,{flag:'wx'});console.log('Generated rollback-only ingestion/automatic-exit rehearsal.');
