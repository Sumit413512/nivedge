import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {ids,sourceFixtures,sourceSnapshot} from './development-paper-rehearsal.mjs';
const q=value=>`'${String(value).replaceAll("'","''")}'`;
const id=(prefix,n)=>`${prefix}0000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
export function buildPositionsRehearsal(){
  let serial=0,checks=0;const statements=[];
  const request=id('8',1),short=id('8',2),shortVersion=id('9',1);
  const mutate=(operation,requestId,revision,details="'{}'::jsonb",mutation=id('a',++serial))=>`public.mutate_development_paper(${q(operation)},${q(requestId)},${q(mutation)},${revision},${details})`;
  const check=(name,expression,state='00000',actor=ids.owner,role='authenticated')=>{checks++;statements.push(`set local role ${role}; select set_config('request.jwt.claims',${q(JSON.stringify({sub:actor,role}))},true); do $test$ declare state text:='00000'; ok boolean; begin begin select (${expression}) into ok; exception when others then get stacked diagnostics state=returned_sqlstate; end; if state<>${q(state)} or (${q(state)}='00000' and ok is distinct from true) then raise exception 'Positions case % failed: %, %',${q(name)},state,ok; end if; end $test$; reset role;`);};
  const status=(call,value)=>`(${call})->>'status'=${q(value)}`;
  const seed=(rid,version,side)=>mutate('create',rid,0,`jsonb_build_object('sourceVersionId',${q(version)},'side',${q(side)},'quantity',50,'expiresAt',now()+interval '30 minutes')`);
  const quote=(rid,phase,n,offset='0 seconds',patch={})=>{
    const v={bid:phase==='entry'?99:110,ask:phase==='entry'?100:111,slippage:phase==='entry'?10:20,fixed:phase==='entry'?2:3,...patch};
    statements.push(`insert into private.development_paper_quotes(id,user_id,request_id,phase,instrument,source_reference,provenance_reference,evidence_kind,observed_at,received_at,approved_until,bid,ask,policy_reference,slippage_bps,fixed_charge,turnover_charge_bps) select ${q(id('b',n))},user_id,request_id,${q(phase)},${v.instrument??"request#>'{orderDraft,instrument}'"},'fixture-quote-NOT-LIVE','rollback-only fixture; no licensed feed claim','fixture',date_trunc('milliseconds',clock_timestamp())+interval ${q(offset)},date_trunc('milliseconds',clock_timestamp())+interval ${q(offset)},date_trunc('milliseconds',clock_timestamp())+interval '1 hour',${v.bid},${v.ask},'fixture-friction-v1',${v.slippage},${v.fixed},5 from private.development_paper_records where user_id=${q(ids.owner)} and request_id=${q(rid)};`);
  };
  const postgres=(name,expression)=>{checks++;statements.push(`do $test$ begin if (${expression}) is distinct from true then raise exception 'Positions invariant failed: %',${q(name)}; end if; end $test$;`);};
  check('anonymous RPC denied',status(mutate('prepare',request,1),'not_found'),'42501',ids.owner,'anon');
  check('unapproved denied',status(mutate('prepare',request,1),'not_found'),'42501',ids.unapproved);
  for(const table of ['development_paper_quotes','development_paper_fills','development_paper_ledger'])check(`direct ${table} read denied`,`(select count(*) from private.${table})=0`,'42501');
  check('long draft created',status(seed(request,ids.version,'buy'),'applied'));
  check('open requires prepare',status(mutate('open',request,1,`'{"stopLoss":90}'`),'invalid_transition'));
  check('prepare applied',status(mutate('prepare',request,1),'applied'));
  check('prepare stale revision',status(mutate('prepare',request,1),'conflict'));
  check('cross owner hidden',status(mutate('open',request,2,`'{"stopLoss":90}'`),'not_found'),'00000',ids.other);
  check('no quote no fill',status(mutate('open',request,2,`'{"stopLoss":90}'`),'fill_unavailable'));
  for(const details of ['{"stopLoss":0}','{"stopLoss":90,"fillPrice":1}','{"stopLoss":"90"}','{"stopLoss":90,"quantity":999}','{"stopLoss":90,"realizedPnl":999}'])check('forged fill inputs denied',`${mutate('open',request,2,q(details)+'::jsonb')} is null`,'22023');
  quote(request,'entry',1,'-31 seconds');check('stale quote denied',status(mutate('open',request,2,`'{"stopLoss":90}'`),'fill_unavailable'));
  statements.push(`delete from private.development_paper_quotes where id=${q(id('b',1))};`);
  quote(request,'entry',2,'5 seconds');check('future quote denied',status(mutate('open',request,2,`'{"stopLoss":90}'`),'fill_unavailable'));
  statements.push(`delete from private.development_paper_quotes where id=${q(id('b',2))};`);
  quote(request,'entry',3,'0 seconds',{instrument:`'{"market":"NFO","symbol":"WRONG"}'::jsonb`});check('instrument mismatch denied',status(mutate('open',request,2,`'{"stopLoss":90}'`),'fill_unavailable'));
  quote(request,'entry',4);check('risk must bound actual fill',`${mutate('open',request,2,`'{"stopLoss":200}'`)} is null`,'22023');
  const openMutation=id('c',1),openCall=mutate('open',request,2,`'{"stopLoss":90,"target":120}'`,openMutation);
  check('long opens',status(openCall,'applied'));check('long open replays',status(openCall,'already_applied'));
  check('changed replay rejected',status(mutate('open',request,2,`'{"stopLoss":80}'`,openMutation),'mutation_mismatch'));
  check('active cannot cancel',status(mutate('cancel',request,3),'invalid_transition'));
  check('active journal preserved position',`(${mutate('append_note',request,1,`'{"id":"position-note","kind":"management_note","note":"Reviewed open risk"}'`)}#>>'{trading,position,status}')='open'`);
  check('close without quote denied',status(mutate('close',request,3),'fill_unavailable'));
  quote(request,'exit',5);const closeMutation=id('c',2),closeCall=mutate('close',request,3,"'{}'::jsonb",closeMutation);
  check('long closes',status(closeCall,'applied'));check('close replays',status(closeCall,'already_applied'));
  check('historical open replay remains open',`(${openCall}#>>'{trading,position,status}')='open'`);
  check('current read stays closed',`(public.read_development_paper(${q(request)})#>>'{trading,position,status}')='closed'`);
  postgres('one entry and one exit fill',`(select count(*) from private.development_paper_fills where user_id=${q(ids.owner)} and request_id=${q(request)})=2`);
  postgres('three ledger entries',`(select count(*) from private.development_paper_ledger where user_id=${q(ids.owner)} and request_id=${q(request)})=3`);
  postgres('ledger gross less charges, no double-counted slippage',`abs((select sum(amount) from private.development_paper_ledger where user_id=${q(ids.owner)} and request_id=${q(request)})-473.753)<0.00000001`);
  // Audit-key collision happens after position/fill/ledger writes; all must roll back.
  check('short created',status(seed(short,shortVersion,'sell'),'applied'));check('short prepared',status(mutate('prepare',short,1),'applied'));
  quote(short,'entry',6,'0 seconds',{bid:100,ask:101});
  const failedMutation=id('c',3);statements.push(`insert into private.development_paper_audit(user_id,mutation_id,request_id,operation,result_revision) values(${q(ids.owner)},${q(failedMutation)},${q(short)},'open',3);`);
  check('audit failure rolls back all effects',`${mutate('open',short,2,`'{"stopLoss":110,"target":90}'`,failedMutation)} is null`,'23505');
  postgres('failed open has no fill or ledger',`not exists(select from private.development_paper_fills where request_id=${q(short)}) and not exists(select from private.development_paper_ledger where request_id=${q(short)}) and (select revision=2 and position is null from private.development_paper_records where user_id=${q(ids.owner)} and request_id=${q(short)})`);
  check('short opens',status(mutate('open',short,2,`'{"stopLoss":110,"target":90}'`),'applied'));
  quote(short,'exit',7,'0 seconds',{bid:89,ask:90});check('short closes',status(mutate('close',short,3),'applied'));
  postgres('short signed PnL',`abs((select (position->>'realizedPnl')::double precision from private.development_paper_records where user_id=${q(ids.owner)} and request_id=${q(short)})-486)<0.00000001`);
  const snapshot={...sourceSnapshot(),opportunityVersionId:shortVersion,opportunityVersionNumber:2,direction:'short'};
  const sql=`begin; insert into auth.users(id,aud,role,is_anonymous,raw_app_meta_data) values (${q(ids.owner)},'authenticated','authenticated',false,'{"nivedge_development":true,"fixture":"nivedge-m006-http"}'),(${q(ids.other)},'authenticated','authenticated',false,'{"nivedge_development":true}'),(${q(ids.unapproved)},'authenticated','authenticated',false,'{}'); ${sourceFixtures()}
insert into private.paper_source_versions(id,opportunity_id,version_number,expert_profile_id,setup_snapshot) values(${q(shortVersion)},${q(ids.opportunity)},2,${q(ids.expert)},${q(JSON.stringify(snapshot))}::jsonb);
${statements.join('\n')}
select ${checks} as assertions_passed,'durable paper positions/fills/accounting rollback rehearsal' as suite;
rollback;`;
  return {sql,checks};
}
if(process.argv[1]?.endsWith('development-paper-positions-rehearsal.mjs')){assert.equal(process.argv[2],'pnnnujpxugsuiqmcatcz');assert.ok(process.argv[3]);const {sql,checks}=buildPositionsRehearsal();writeFileSync(process.argv[3],sql);console.log(`Prepared ${checks} rollback-only position/fill/accounting assertions.`);}
