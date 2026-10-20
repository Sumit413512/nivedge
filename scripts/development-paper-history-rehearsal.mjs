import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {ids,sourceFixtures} from './development-paper-rehearsal.mjs';
export function historyRehearsal(){
return `begin;
insert into auth.users(id,aud,role,is_anonymous,raw_app_meta_data) values
('${ids.owner}','authenticated','authenticated',false,'{"nivedge_development":true}'),
('${ids.other}','authenticated','authenticated',false,'{"nivedge_development":true}'),
('${ids.unapproved}','authenticated','authenticated',false,'{}');
${sourceFixtures()}
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"${ids.owner}","role":"authenticated"}',true);
do $test$ declare i integer; result jsonb; begin
for i in 1..26 loop
result:=public.mutate_development_paper('create',('70000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,('71000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,0,jsonb_build_object('sourceVersionId','${ids.version}','side','buy','quantity',i,'expiresAt',now()+interval '1 hour'));
if result->>'status'<>'applied' then raise exception 'Seed failure'; end if;
end loop;
result:=public.mutate_development_paper('create','00000000-0000-0000-0000-000000000000','72000000-0000-4000-8000-000000000001',0,jsonb_build_object('sourceVersionId','${ids.version}','side','buy','quantity',1,'expiresAt',now()+interval '1 hour'));
if result->>'status'<>'applied' then raise exception 'Zero request ID seed failure'; end if;
end $test$;
reset role;
update private.development_paper_records set created_at='2026-10-20T12:00:00.123456Z' where user_id='${ids.owner}';
update private.development_paper_records set created_at='2026-10-20T12:00:00.123457Z' where user_id='${ids.owner}' and request_id='70000000-0000-4000-8000-000000000026';
set local role authenticated;
do $test$ declare a jsonb; b jsonb; begin
a:=public.list_development_paper('','00000000-0000-0000-0000-000000000000',20);
if jsonb_array_length(a->'items')<>20 then raise exception 'First page size'; end if;
if a#>>'{items,0,requestId}'<>'70000000-0000-4000-8000-000000000026' then raise exception 'Microsecond ordering lost'; end if;
if a#>>'{next,createdAt}'<>'2026-10-20T12:00:00.123456Z' then raise exception 'Cursor precision lost'; end if;
if a#>>'{next,requestId}'<>'70000000-0000-4000-8000-000000000007' then raise exception 'Tie ordering lost'; end if;
b:=public.list_development_paper(a#>>'{next,createdAt}',(a#>>'{next,requestId}')::uuid,20);
if jsonb_array_length(b->'items')<>7 or b->'next'<>'null'::jsonb then raise exception 'Last page'; end if;
if b#>>'{items,0,requestId}'<>'70000000-0000-4000-8000-000000000006' then raise exception 'Cursor boundary duplicated/skipped'; end if;
if b#>>'{items,6,requestId}'<>'00000000-0000-0000-0000-000000000000' then raise exception 'Zero ID skipped'; end if;
if jsonb_array_length(public.list_development_paper('2026-10-20T12:00:00.123456Z','00000000-0000-0000-0000-000000000000',20)->'items')<>0 then raise exception 'Zero cursor ID treated as absent'; end if;
begin perform public.list_development_paper('','00000000-0000-0000-0000-000000000000',51);raise exception 'Unbounded page allowed';exception when invalid_parameter_value then null;end;
begin perform public.list_development_paper('','00000000-0000-0000-0000-000000000000',0);raise exception 'Zero page allowed';exception when invalid_parameter_value then null;end;
begin perform public.list_development_paper('infinity','00000000-0000-0000-0000-000000000000',20);raise exception 'Infinite cursor allowed';exception when invalid_parameter_value then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"${ids.other}","role":"authenticated"}',true);
do $test$ begin if jsonb_array_length(public.list_development_paper('','00000000-0000-0000-0000-000000000000',20)->'items')<>0 then raise exception 'Cross-owner leakage';end if;end $test$;
select set_config('request.jwt.claims','{"sub":"${ids.unapproved}","role":"authenticated"}',true);
do $test$ begin begin perform public.list_development_paper('','00000000-0000-0000-0000-000000000000',20);raise exception 'Unapproved history allowed';exception when insufficient_privilege then null;end;end $test$;
reset role;
set local role anon;
do $test$ begin begin perform public.list_development_paper('','00000000-0000-0000-0000-000000000000',20);raise exception 'Anon history allowed';exception when insufficient_privilege then null;end;end $test$;
reset role;
select 14 as history_assertions_passed;
rollback;`;
}
if(process.argv[1]?.endsWith('development-paper-history-rehearsal.mjs')){
assert.equal(process.argv[2],'pnnnujpxugsuiqmcatcz');assert.ok(process.argv[3]);writeFileSync(process.argv[3],historyRehearsal());console.log('Generated14 rollback-only history checks.');
}
