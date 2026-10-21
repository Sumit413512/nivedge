import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {createServerClient} from '@supabase/ssr';
import {ids} from './development-paper-rehearsal.mjs';
const [base,fixturePath,statePath,phase,reportPath]=process.argv.slice(2);
assert.ok(['http://127.0.0.1:3100','https://nivedge.jagtapsumit192005.workers.dev'].includes(base));
assert.ok(['prepare','open','close'].includes(phase));assert.ok(fixturePath&&statePath&&reportPath);
const config=JSON.parse(readFileSync('config/development-supabase.json'));assert.equal(config.projectRef,'pnnnujpxugsuiqmcatcz');
const {users}=JSON.parse(readFileSync(fixturePath));const contexts=[],checks=[];const check=(name,ok)=>{assert.ok(ok,name);checks.push({name,passed:true});};
const temp=mkdtempSync(join(tmpdir(),'nivedge-position-http-'));
const compilation=spawnSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'src/modules/paper-trading/development-api.ts','src/modules/paper-trading/commands.ts','src/modules/paper-trading/accounting.ts','src/modules/paper-trading/execution-friction.ts','--target','ES2022','--module','commonjs','--strict','--skipLibCheck','--ignoreConfig','--outDir',temp],{encoding:'utf8'});
assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
const require=createRequire(import.meta.url),module=name=>require(join(temp,'modules/paper-trading/'+name+'.js'));
const {validateDevelopmentPaperResult}=module('development-api');const {createPaperExecutionFrictionEvidence}=module('execution-friction');const {calculateClosedPaperPositionAccounting}=module('accounting');
const closeEnough=(a,b)=>Math.abs(a-b)<=Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b))*64;
async function context(user){const jar=new Map();const client=createServerClient(config.url,config.publishableKey,{auth:{autoRefreshToken:false,detectSessionInUrl:false},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:cs=>cs.forEach(c=>c.value?jar.set(c.name,c.value):jar.delete(c.name))}});const ctx={client,jar};contexts.push(ctx);assert.equal((await client.auth.signInWithPassword({email:user.email,password:user.password})).error,null);return ctx;}
async function post(ctx,command){const response=await fetch(base+'/api/development/paper',{method:'POST',headers:{Origin:base,'Content-Type':'application/json',Cookie:[...ctx.jar].map(([k,v])=>`${k}=${v}`).join('; ')},body:JSON.stringify(command),signal:AbortSignal.timeout(30000)});check('mutation response private/no-store',/private/.test(response.headers.get('cache-control'))&&/no-store/.test(response.headers.get('cache-control')));return{status:response.status,body:await response.json()};}
async function read(ctx,requestId){const response=await fetch(base+'/api/development/paper?requestId='+requestId,{headers:{Cookie:[...ctx.jar].map(([k,v])=>`${k}=${v}`).join('; ')},signal:AbortSignal.timeout(30000)});assert.equal(response.status,200);const body=await response.json();validateDevelopmentPaperResult(body,users[0].id,requestId);return body;}
try{
const [owner,other,unapproved]=await Promise.all(users.map(context));
let state=phase==='prepare'?{requestId:randomUUID(),createMutation:randomUUID(),prepareMutation:randomUUID(),openMutation:randomUUID(),closeMutation:randomUUID()}:JSON.parse(readFileSync(statePath));
const command=(operation,revision,details={},mutationId=randomUUID())=>({operation,requestId:state.requestId,mutationId,expectedRevision:revision,details});
if(phase==='prepare'){
 const created=await post(owner,command('create',null,{sourceVersionId:ids.version,side:'buy',quantity:50,expiresAt:new Date(Date.now()+1500000).toISOString()},state.createMutation));check('draft created',created.status===200&&created.body.status==='applied');
 const prepared=await Promise.all(Array.from({length:5},()=>post(owner,command('prepare',1,{},state.prepareMutation))));check('one prepare and four exact replays',prepared.filter(r=>r.body.status==='applied').length===1&&prepared.filter(r=>r.body.status==='already_applied').length===4);
 check('cross-owner prepare hidden',(await post(other,command('prepare',2))).status===404);check('unapproved prepare denied',(await post(unapproved,command('prepare',2))).status===403);
 check('open without protected quote stops safely',(await post(owner,command('open',2,{stopLoss:90}))).body.status==='fill_unavailable');
 for(const details of [{stopLoss:0},{stopLoss:90,fillPrice:1},{stopLoss:90,quantity:999},{stopLoss:90,realizedPnl:999}])check('client fill inputs rejected',(await post(owner,command('open',2,details))).status===400);
 const current=await read(owner,state.requestId);check('waiting state persists without a position',current.trading.request.status==='awaiting_market_data'&&current.trading.position===null&&current.trading.revision===2);
 state.prepared=current.trading;
}else if(phase==='open'){
 async function open(){const deadline=Date.now()+(process.env.NIVEDGE_WAIT_FOR_FIXTURE_OPEN==='1'?300000:0);let result;do{result=await post(owner,command('open',2,{stopLoss:90,target:120},state.openMutation));if(result.body.status!=='fill_unavailable'||Date.now()>=deadline)return result;await new Promise(resolve=>setTimeout(resolve,250));}while(true);}
 const calls=await Promise.all(Array.from({length:5},open));check('one open and four exact replays: '+calls.map(r=>r.status+':'+(r.body.status??r.body.error)).join(','),calls.filter(r=>r.body.status==='applied').length===1&&calls.filter(r=>r.body.status==='already_applied').length===4);
 const current=await read(owner,state.requestId);check('open position survives independent session read',current.trading.request.status==='active'&&current.trading.position.status==='open'&&current.trading.revision===3);
 const position=current.trading.position;
 const expected=createPaperExecutionFrictionEvidence({phase:'entry',side:'buy',quantity:50,observedPrice:100},{policyReference:'fixture-friction-v1',entrySlippageBps:10,exitSlippageBps:20,fixedChargePerOrder:2,turnoverChargeBps:5,assumptions:['Configured simulation assumptions; not broker or statutory fees.']});
 for(const key of ['simulatedPrice','turnover','slippageCost','effectiveSlippageBps','turnoverSimulatedCharge','totalSimulatedCharges','totalExecutionFriction'])check(`entry ${key} matches domain calculator`,closeEnough(position.entryEvidence.executionFriction[key],expected[key]));
 const planned=module('commands').planOpenPaperTradingMutation(state.prepared,{mutationId:state.openMutation,positionId:state.requestId,plan:{opportunityVersionId:ids.version,direction:'long',quantity:50,intendedEntry:position.entryPrice,stopLoss:90,target:120},entryEvidence:position.entryEvidence});check('database open matches existing domain planner',isDeepStrictEqual(planned.nextRequest,current.trading.request)&&isDeepStrictEqual(planned.nextPosition,position));
 const note=await post(owner,command('append_note',1,{id:randomUUID(),kind:'management_note',note:'Position HTTP acceptance — open risk reviewed.'}));check('journal append keeps open position',note.body.trading.position.status==='open'&&note.body.trading.revision===3&&note.body.journal.revision===2);
 check('active cancellation denied',(await post(owner,command('cancel',3))).status===409);check('close without exit quote stops safely',(await post(owner,command('close',3))).body.status==='fill_unavailable');
 state.open=current.trading;
}else{
 const calls=await Promise.all(Array.from({length:5},()=>post(owner,command('close',3,{},state.closeMutation))));check('one close and four exact replays',calls.filter(r=>r.body.status==='applied').length===1&&calls.filter(r=>r.body.status==='already_applied').length===4);
 const current=await read(owner,state.requestId);check('completed position persists',current.trading.request.status==='completed'&&current.trading.position.status==='closed'&&current.trading.revision===4);
 const position=current.trading.position;const accounting=calculateClosedPaperPositionAccounting(position);
 check('gross PnL correct',closeEnough(accounting.grossRealizedPnl,484));check('entry charges correct',closeEnough(accounting.entrySimulatedCharges,4.5025));check('exit charges correct',closeEnough(accounting.exitSimulatedCharges,5.7445));check('net PnL subtracts charges once',closeEnough(accounting.netRealizedPnl,473.753));
 const planned=module('commands').planClosePaperTradingMutation(state.open,{mutationId:state.closeMutation,exitEvidence:position.exitEvidence,exitReason:'manual'});check('database close matches domain planner',isDeepStrictEqual(planned.nextRequest,current.trading.request)&&isDeepStrictEqual(planned.nextPosition,position));
 const historical=await post(owner,command('open',2,{stopLoss:90,target:120},state.openMutation));check('historical replay retained without reopening',historical.body.status==='already_applied'&&historical.body.trading.position.status==='open'&&(await read(owner,state.requestId)).trading.position.status==='closed');
 check('new close after completion denied',(await post(owner,command('close',4))).status===409);check('journal retained after close',current.journal.context.journal.length===1);
 state.closed=current.trading;state.accounting=accounting;
}
writeFileSync(statePath,JSON.stringify(state,null,2));writeFileSync(reportPath,JSON.stringify({base,phase,assertions_passed:checks.length,checks,passed:true},null,2));console.log(`${phase}: ${checks.length} real position/fill/accounting HTTP assertions passed.`);
}finally{for(const ctx of contexts)await ctx.client.auth.signOut({scope:'local'});rmSync(temp,{recursive:true,force:true});}
