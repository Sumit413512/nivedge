import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {ids,sourceFixtures} from './development-paper-rehearsal.mjs';
const [project,path]=process.argv.slice(2);assert.equal(project,'pnnnujpxugsuiqmcatcz');assert.ok(path);
const quote=value=>`'${String(value).replaceAll("'","''")}'`;
let count=0;
const role=(actor)=>`set local role authenticated;select set_config('request.jwt.claims',${quote(JSON.stringify({sub:actor,role:'authenticated'}))},true);`;
const check=(name,expression,expected='00000')=>{count++;return `do $t$ declare observed text:='00000'; passed boolean; begin begin select (${expression}) into passed; exception when others then get stacked diagnostics observed=returned_sqlstate; end; if observed<>${quote(expected)} or (observed='00000' and passed is distinct from true) then raise exception 'Portfolio assertion %: state=% passed=%',${quote(name)},observed,passed; end if; end $t$;`;};
const sql=`begin;
insert into auth.users(id,aud,role,is_anonymous,raw_app_meta_data) values
('${ids.owner}','authenticated','authenticated',false,'{"nivedge_development":true}'),
('${ids.other}','authenticated','authenticated',false,'{"nivedge_development":true}'),
('${ids.unapproved}','authenticated','authenticated',false,'{}');
${sourceFixtures()}
set local role anon;
${check('anonymous execute denied','public.read_development_paper_portfolio() is null','42501')}
${role(ids.unapproved)}
${check('fresh unapproved denied','public.read_development_paper_portfolio() is null','42501')}
${role(ids.owner)}
${check('empty complete snapshot',"public.read_development_paper_portfolio()->'items'='[]'::jsonb")}
${check('empty status',"public.read_development_paper_portfolio()->>'status'='ok'")}
${check('snapshot clock',"(public.read_development_paper_portfolio()->>'evaluatedAt')::timestamptz<=clock_timestamp()")}
do $seed$ declare i integer; key uuid; result jsonb; begin for i in 1..201 loop
  key := ('71000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid;
  result:=public.mutate_development_paper('create',key,key,0,jsonb_build_object('sourceVersionId','${ids.version}','side','buy','quantity',50,'expiresAt',clock_timestamp()+interval '1 hour'));
  if result->>'status'<>'applied' then raise exception 'Fixture seed failed'; end if;
end loop; end $seed$;
${check('201 refuses partial overview',"public.read_development_paper_portfolio()=' {\"status\":\"capacity_exceeded\"}'::jsonb")}
${role(ids.other)}
${check('cross owner excluded',"public.read_development_paper_portfolio()->'items'='[]'::jsonb")}
reset role;
delete from private.development_paper_audit where user_id='${ids.owner}' and request_id='71000000-0000-4000-8000-000000000201';
delete from private.development_paper_records where user_id='${ids.owner}' and request_id='71000000-0000-4000-8000-000000000201';
${role(ids.owner)}
${check('200 exact boundary complete',"jsonb_array_length(public.read_development_paper_portfolio()->'items')=200")}
${check('snapshot carries revisions',"(public.read_development_paper_portfolio()#>>'{items,0,revision}')::int=1")}
${check('no imaginary positions',"public.read_development_paper_portfolio()#>'{items,0,position}'='null'::jsonb")}
${check('no journal transfer',"not ((public.read_development_paper_portfolio()#>'{items,0}')?'context')")}
reset role;
update private.development_paper_records set request=request||jsonb_build_object('fixturePadding',repeat('x',500000)) where user_id='${ids.owner}' and request_id in (select request_id from private.development_paper_records where user_id='${ids.owner}' order by request_id limit 5);
${role(ids.owner)}
${check('byte capacity refuses partial overview',"public.read_development_paper_portfolio()->>'status'='capacity_exceeded'")}
reset role;
update private.development_paper_access set expires_at=clock_timestamp()-interval '1 second' where user_id='${ids.owner}';
${role(ids.owner)}
${check('expired access denied before data',"public.read_development_paper_portfolio() is null",'42501')}
reset role;
update private.development_paper_access set expires_at=clock_timestamp()+interval '1 hour' where user_id='${ids.owner}';
update auth.users set raw_app_meta_data='{}' where id='${ids.owner}';
${role(ids.owner)}
${check('revoked trusted approval denied',"public.read_development_paper_portfolio() is null",'42501')}
reset role;
${check('public wrapper invoker',"not (select prosecdef from pg_proc where oid='public.read_development_paper_portfolio()'::regprocedure)")}
${check('private definer',"(select prosecdef from pg_proc where oid='private.read_development_paper_portfolio()'::regprocedure)")}
${check('anon privileges removed',"not has_function_privilege('anon','public.read_development_paper_portfolio()','execute')")}
${check('service role privileges removed',"not has_function_privilege('service_role','public.read_development_paper_portfolio()','execute')")}
${check('no quote side effects',"(select count(*) from private.development_paper_quotes)=0")}
${check('no ledger side effects',"(select count(*) from private.development_paper_ledger)=0")}
select ${count} as portfolio_assertions_passed;
rollback;`;
writeFileSync(path,sql,{flag:'wx'});console.log(`Generated ${count} rollback-only development portfolio assertions.`);
