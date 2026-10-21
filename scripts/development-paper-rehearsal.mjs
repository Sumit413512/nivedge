import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

export const ids = Object.fromEntries(['owner','other','unapproved','org','expert','version','opportunity','request','rollback','create','append','cancel','auditFailure'].map((name,i)=>[name,`60000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`]));
const q=value=>`'${String(value).replaceAll("'","''")}'`;
export function sourceSnapshot() {
  return {snapshotVersion:'paper-setup-snapshot-v1',opportunityId:ids.opportunity,opportunityVersionId:ids.version,opportunityVersionNumber:1,
    instrument:{market:'NFO',symbol:'M006-FIXTURE-NOT-LIVE',instrumentId:'NFO:M006-FIXTURE'},direction:'long',executionMode:'paper',
    source:{expertProfileId:ids.expert,displayName:'M006 fixture',organizationName:'M006 fixture',legalName:'M006 fixture',registrationType:'fixture-only',registrationNumber:'NOT-REGISTERED-FIXTURE',registrationStatus:'fixture-only',publicationPermission:'fixture-only'},capturedAt:new Date().toISOString()};
}
export const sourceFixtures = () => `
insert into public.organizations(id,kind,legal_name,slug,created_by) values(${q(ids.org)},'other','M006 disposable fixture','m006-disposable-fixture',${q(ids.owner)});
insert into public.expert_profiles(id,organization_id,public_name) values(${q(ids.expert)},${q(ids.org)},'M006 disposable fixture');
insert into private.paper_source_versions(id,opportunity_id,version_number,expert_profile_id,setup_snapshot) values(${q(ids.version)},${q(ids.opportunity)},1,${q(ids.expert)},${q(JSON.stringify(sourceSnapshot()))}::jsonb);
insert into private.development_paper_access(user_id,expires_at) values(${q(ids.owner)},now()+interval '1 hour'),(${q(ids.other)},now()+interval '1 hour'),(${q(ids.unapproved)},now()+interval '1 hour');`;

export function buildPaperRehearsal() {
  const cases=[];
  const add=(name,role,actor,expression,state='00000')=>cases.push({name,role,actor,expression,state});
  const details=`jsonb_build_object('sourceVersionId',${q(ids.version)},'side','buy','quantity',50,'expiresAt',now()+interval '30 minutes')`;
  // Constant semantic body for replay: timestamp must not change between calls.
  const fixedDetails=`jsonb_build_object('sourceVersionId',${q(ids.version)},'side','buy','quantity',50,'expiresAt',date_trunc('hour',now())+interval '2 hours')`;
  const call=(op,id,mutation,rev,d='\'{}\'::jsonb')=>`public.mutate_development_paper(${q(op)},${q(id)},${q(mutation)},${rev??'null'},${d})`;
  const status=(call,value)=>`(${call})->>'status'=${q(value)}`;
  const own=(name,expr,state)=>add(name,'authenticated',ids.owner,expr,state);
  add('anonymous RPC denied','anon',null,`public.read_development_paper(${q(ids.request)}) is null`,'42501');
  add('unapproved fresh Auth denied','authenticated',ids.unapproved,`public.read_development_paper(${q(ids.request)}) is null`,'42501');
  for(const table of ['development_paper_access','paper_source_versions','development_paper_records','development_paper_receipts','development_paper_audit']) {
    own(`direct ${table} read denied`,`(select count(*) from private.${table})=0`,'42501');
    own(`direct ${table} delete denied`,`delete from private.${table}`,'42501');
  }
  own('create atomically applies',status(call('create',ids.request,ids.create,null,fixedDetails),'applied'));
  own('exact retry returns receipt',status(call('create',ids.request,ids.create,null,fixedDetails),'already_applied'));
  own('changed retry rejected',status(call('create',ids.request,ids.create,null,details),'mutation_mismatch'));
  own('owner read trading revision1',`(public.read_development_paper(${q(ids.request)})#>>'{trading,revision}')::int=1`);
  own('owner read journal revision1',`(public.read_development_paper(${q(ids.request)})#>>'{journal,revision}')::int=1`);
  add('cross owner read hidden','authenticated',ids.other,status(`public.read_development_paper(${q(ids.request)})`,'not_found'));
  add('cross owner cancel hidden','authenticated',ids.other,status(call('cancel',ids.request,ids.cancel,1),'not_found'));
  const note=`'{"id":"note-1","kind":"plan_note","note":"Risk reviewed 📝"}'::jsonb`;
  own('journal append applies',status(call('append_note',ids.request,ids.append,1,note),'applied'));
  own('journal exact retry',status(call('append_note',ids.request,ids.append,1,note),'already_applied'));
  own('journal revision increments',`(public.read_development_paper(${q(ids.request)})#>>'{journal,revision}')::int=2`);
  own('journal does not change trade revision',`(public.read_development_paper(${q(ids.request)})#>>'{trading,revision}')::int=1`);
  own('stale journal conflict',status(call('append_note',ids.request,ids.cancel,1,note),'conflict'));
  own('cancel applies at trade revision1',status(call('cancel',ids.request,ids.cancel,1),'applied'));
  own('cancel historical retry',status(call('cancel',ids.request,ids.cancel,1),'already_applied'));
  own('create replay keeps original revision',`(${call('create',ids.request,ids.create,null,fixedDetails)}#>>'{trading,revision}')::int=1`);
  for (const [name,value] of [['owner injection',`jsonb_build_object('userId',${q(ids.other)})`],['arbitrary PnL',`'{"realizedPnl":999}'::jsonb`]]) {
    own(name,`${call('create',ids.rollback,ids.auditFailure,null,`${fixedDetails} || ${value}`)} is null`,'22023');
  }
  for(const [name,patch] of [['quantity string',`'{"quantity":"50"}'`],['negative quantity',`'{"quantity":-1}'`],['fractional quantity',`'{"quantity":1.5}'`],['wrong direction',`'{"side":"sell"}'`],['null expiration',`'{"expiresAt":null}'`]]) {
    own(name,`${call('create',ids.rollback,ids.auditFailure,null,`${fixedDetails} || ${patch}::jsonb`)} is null`,'22023');
  }
  for(const revision of ['0','-1','9007199254740991']) own(`invalid revision ${revision}`,`${call('cancel',ids.request,ids.auditFailure,revision)} is null`,'22023');
  own('unsupported broker execution rejected',`${call('broker_execute',ids.request,ids.auditFailure,2)} is null`,'22023');
  own('blank journal rejected',`${call('append_note',ids.request,ids.auditFailure,2,`'{"id":"blank","kind":"plan_note","note":"  "}'::jsonb`)} is null`,'22023');
  own('duplicate note identity rejected',`${call('append_note',ids.request,ids.auditFailure,2,note)} is null`,'22023');
  own('invalid note kind rejected',`${call('append_note',ids.request,ids.auditFailure,2,`'{"id":"bad","kind":"fill","note":"bad"}'::jsonb`)} is null`,'22023');
  own('Unicode whitespace-only note rejected',`${call('append_note',ids.request,ids.auditFailure,2,`${q(JSON.stringify({id:'blank',kind:'plan_note',note:'\n\t\u00a0\uFEFF'}))}::jsonb`)} is null`,'22023');
  own('UTF-8 note limit enforced',`${call('append_note',ids.request,ids.auditFailure,2,`jsonb_build_object('id','large','kind','plan_note','note',repeat('क',1500))`)} is null`,'22023');
  // Pre-existing audit key forces the final INSERT to fail, after record/receipt writes.
  own('audit failure rolls back entire operation',`${call('create',ids.rollback,ids.auditFailure,null,fixedDetails)} is null`,'23505');
  own('rollback record absent',status(`public.read_development_paper(${q(ids.rollback)})`,'not_found'));
  const setup=`begin;
insert into auth.users(id,aud,role,is_anonymous,raw_app_meta_data) values
(${q(ids.owner)},'authenticated','authenticated',false,'{"nivedge_development":true}'),
(${q(ids.other)},'authenticated','authenticated',false,'{"nivedge_development":true}'),
(${q(ids.unapproved)},'authenticated','authenticated',false,'{}');
${sourceFixtures()}
insert into private.development_paper_audit(user_id,mutation_id,request_id,operation,result_revision) values(${q(ids.owner)},${q(ids.auditFailure)},${q(ids.rollback)},'create',1);
`;
  const statements=cases.map(({name,role,actor,expression,state})=>`set local role ${role};
select set_config('request.jwt.claims',${q(JSON.stringify({sub:actor,role}))},true);
do $test$ declare observed text:='00000'; passed boolean; begin
  if current_user <> ${q(role)} then raise exception 'Wrong role'; end if;
  begin ${expression.startsWith('delete ') ? `execute ${q(expression)}; passed:=true;` : `select (${expression}) into passed;`} exception when others then get stacked diagnostics observed=returned_sqlstate; end;
  if observed <> ${q(state)} or (${q(state)}='00000' and passed is distinct from true) then raise exception 'Paper case failed: %, SQLSTATE %, result %',${q(name)},observed,passed; end if;
end $test$;
reset role;`).join('\n');
  const final=`do $test$ begin
if (select count(*) from private.development_paper_records where user_id=${q(ids.owner)})<>1 or
   (select count(*) from private.development_paper_receipts where user_id=${q(ids.owner)})<>3 or
   (select count(*) from private.development_paper_audit where user_id=${q(ids.owner)})<>4 then raise exception 'Atomic inventory mismatch'; end if;
end $test$;
update auth.users set raw_app_meta_data='{"nivedge_development":"true"}' where id=${q(ids.owner)};
set local role authenticated;
select set_config('request.jwt.claims',${q(JSON.stringify({sub:ids.owner,role:'authenticated',app_metadata:{nivedge_development:true}}))},true);
do $test$ begin
begin perform public.read_development_paper(${q(ids.request)}); raise exception 'Fresh approval revocation was ignored'; exception when insufficient_privilege then null; end;
end $test$;
reset role;
update auth.users set raw_app_meta_data='{"nivedge_development":true}' where id=${q(ids.owner)};
update private.development_paper_access set granted_at=now()-interval '2 hours',expires_at=now()-interval '1 hour' where user_id=${q(ids.owner)};
set local role authenticated;
do $test$ begin
begin perform public.read_development_paper(${q(ids.request)}); raise exception 'Expired access was ignored'; exception when insufficient_privilege then null; end;
end $test$;
reset role;
select ${cases.length+3} as assertions_passed, 'development paper database rehearsal' as suite;
rollback;`;
  return {sql:setup+statements+final,cases};
}
if(process.argv[1]?.endsWith('development-paper-rehearsal.mjs')) {
  assert.equal(process.argv[2],'pnnnujpxugsuiqmcatcz','Dedicated development project required');
  assert.ok(process.argv[3],'Provide SQL output path');
  const {sql,cases}=buildPaperRehearsal(); writeFileSync(process.argv[3],sql); console.log(`Generated ${cases.length+3} rollback-only database assertions.`);
}
