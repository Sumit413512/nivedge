import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createServerClient} from '@supabase/ssr';
import {ids} from './development-paper-rehearsal.mjs';

const [base,fixturePath,reportPath]=process.argv.slice(2);
assert.ok(['http://127.0.0.1:3100','https://nivedge.jagtapsumit192005.workers.dev'].includes(base));
assert.ok(fixturePath&&reportPath);
const config=JSON.parse(readFileSync('config/development-supabase.json'));
assert.equal(config.projectRef,'pnnnujpxugsuiqmcatcz');
const {users}=JSON.parse(readFileSync(fixturePath));
assert.equal(users.length,3);
const checks=[];const contexts=[];
function record(name,condition){assert.ok(condition,name);checks.push({name,passed:true});}
async function context(user){
  const jar=new Map();
  const client=createServerClient(config.url,config.publishableKey,{auth:{autoRefreshToken:false,detectSessionInUrl:false},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:cookies=>cookies.forEach(({name,value})=>value?jar.set(name,value):jar.delete(name))}});
  const ctx={jar,client,token:null};contexts.push(ctx);
  const result=await client.auth.signInWithPassword({email:user.email,password:user.password});
  assert.equal(result.error,null,'Disposable sign-in failed');ctx.token=result.data.session.access_token;return ctx;
}
async function api(ctx,command,query,overrides={}){
  const {headers:extraHeaders,...extra}=overrides;
  const response=await fetch(`${base}/api/development/paper${query??''}`,{
    method:command===undefined?'GET':'POST',redirect:'manual',signal:AbortSignal.timeout(30000),
    headers:{...(ctx?{Cookie:[...ctx.jar].map(([k,v])=>`${k}=${v}`).join('; ')}:{}),...(command===undefined?{}:{Origin:base,'Content-Type':'application/json'}),...extraHeaders},
    ...(command===undefined?{}:{body:JSON.stringify(command)}),...extra,
  });
  record(`private/no-store response ${checks.length}`,/private/.test(response.headers.get('cache-control')??'')&&/no-store/.test(response.headers.get('cache-control')??''));
  return {status:response.status,body:await response.json()};
}
async function raw(ctx,path,body,headers={}){
  const response=await fetch(`${config.url}/rest/v1/${path}`,{method:body?'POST':'GET',signal:AbortSignal.timeout(30000),headers:{apikey:config.publishableKey,...(ctx?{Authorization:`Bearer ${ctx.token}`} :{}),...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
  return {status:response.status,body:await response.json()};
}
const query=id=>`?requestId=${id}`;
const create=(requestId=randomUUID(),mutationId=randomUUID())=>({operation:'create',requestId,mutationId,expectedRevision:null,details:{sourceVersionId:ids.version,side:'buy',quantity:50,expiresAt:new Date(Date.now()+1800000).toISOString()}});
try {
  record('signed-out paper read denied',(await api(null,undefined,query(randomUUID()))).status===401);
  const [owner,other,unapproved]=await Promise.all(users.map(context));
  record('unapproved paper access denied',(await api(unapproved,undefined,query(randomUUID()))).status===403);
  record('missing request identifier rejected',(await api(owner)).status===400);
  record('query owner injection rejected',(await api(owner,undefined,query(randomUUID())+'&userId='+users[1].id)).status===400);
  const command=create();
  const created=await api(owner,command);
  record('create persists trading and empty journal atomically',created.status===200&&created.body.status==='applied'&&created.body.trading.revision===1&&created.body.journal.revision===1&&created.body.journal.context.journal.length===0);
  record('server derives owner and paper-only state',created.body.trading.request.userId===users[0].id&&created.body.trading.position===null&&created.body.trading.request.status==='draft'&&created.body.trading.request.setupSnapshot.executionMode==='paper');
  const newSession=await context(users[0]);
  const persisted=await api(newSession,undefined,query(command.requestId));
  record('independent session reads durable state',persisted.status===200&&persisted.body.trading.request.id===command.requestId);
  record('upper-case UUID lookup normalized',(await api(owner,undefined,query(command.requestId.toUpperCase()))).status===200);
  record('exact create retry returns receipt',(await api(owner,command)).body.status==='already_applied');
  record('reused mutation with different data denied',(await api(owner,{...command,details:{...command.details,quantity:51}})).body.status==='mutation_mismatch');
  record('cross-user read hidden',(await api(other,undefined,query(command.requestId))).status===404);
  record('cross-user cancellation hidden',(await api(other,{operation:'cancel',requestId:command.requestId,mutationId:randomUUID(),expectedRevision:1,details:{}})).status===404);
  const same=create();
  const retries=await Promise.all(Array.from({length:5},()=>api(owner,same)));
  record('simultaneous identical create applies exactly once',retries.filter(r=>r.body.status==='applied').length===1&&retries.filter(r=>r.body.status==='already_applied').length===4);
  const race=create();
  const creations=await Promise.all([api(owner,race),api(owner,{...race,mutationId:randomUUID()})]);
  record('simultaneous different mutations cannot duplicate a request',creations.filter(r=>r.body.status==='applied').length===1&&creations.filter(r=>r.body.status==='conflict').length===1);
  const notes=[1,2].map(n=>({operation:'append_note',requestId:command.requestId,mutationId:randomUUID(),expectedRevision:1,details:{id:`note-${n}`,kind:'plan_note',note:`Risk reviewed ${n} 📝`}}));
  const noteResults=await Promise.all(notes.map(note=>api(owner,note)));
  const winner=noteResults.findIndex(r=>r.body.status==='applied');
  record('simultaneous journal writers receive CAS conflict',winner>=0&&noteResults.filter(r=>r.body.status==='applied').length===1&&noteResults.filter(r=>r.body.status==='conflict').length===1);
  const afterNotes=await api(owner,undefined,query(command.requestId));
  record('journal append preserves trading revision',afterNotes.body.journal.revision===2&&afterNotes.body.journal.context.journal.length===1&&afterNotes.body.trading.revision===1);
  const cancel={operation:'cancel',requestId:command.requestId,mutationId:randomUUID(),expectedRevision:1,details:{}};
  const cancels=await Promise.all([api(owner,cancel),api(owner,{...cancel,mutationId:randomUUID()})]);
  record('simultaneous cancellation applies once',cancels.filter(r=>r.body.status==='applied').length===1&&cancels.filter(r=>r.body.status==='conflict').length===1);
  const oldReceipt=await api(owner,notes[winner]);
  record('historical journal receipt survives later trading changes',oldReceipt.body.status==='already_applied'&&oldReceipt.body.trading.revision===1);
  const review=await api(owner,{...notes[winner],mutationId:randomUUID(),expectedRevision:2,details:{id:'review-1',kind:'review_note',note:'Cancelled plan reviewed'}});
  record('review note uses independent journal revision',review.status===200&&review.body.journal.revision===3&&review.body.trading.revision===2);
  for(const [name,patch] of [['owner',{userId:users[1].id}],['timestamp',{createdAt:'forged'}],['fill',{operation:'open'}],['unsafe revision',{expectedRevision:Number.MAX_SAFE_INTEGER}]]) record(`${name} injection denied`,(await api(owner,{...command,...patch})).status===400);
  for(const [name,details] of [['owner',{...command.details,userId:users[1].id}],['negative quantity',{...command.details,quantity:-1}],['string quantity',{...command.details,quantity:'50'}],['non-finite price',{...command.details,limitPrice:null}],['invalid date',{...command.details,expiresAt:'tomorrow'}]]) record(`create ${name} denied`,(await api(owner,{...create(),details})).status===400);
  record('blank Unicode journal denied',(await api(owner,{...notes[0],mutationId:randomUUID(),expectedRevision:3,details:{id:'blank',kind:'plan_note',note:'\n\t\uFEFF'}})).status===400);
  record('UTF-8 journal limit denied',(await api(owner,{...notes[0],mutationId:randomUUID(),expectedRevision:3,details:{id:'large',kind:'plan_note',note:'क'.repeat(1500)}})).status===400);
  record('cross-origin POST denied',(await api(owner,command,undefined,{headers:{Origin:'https://untrusted.example','Content-Type':'application/json'}})).status===403);
  record('wrong media type denied',(await api(owner,command,undefined,{headers:{Origin:base,'Content-Type':'text/plain'}})).status===415);
  record('oversized body denied',(await api(owner,command,undefined,{body:' '.repeat(32769)})).status===413);
  record('invalid UTF-8 denied',(await api(owner,command,undefined,{body:new Uint8Array([0xff])})).status===400);
  const privateTable=await raw(owner,'development_paper_records',null,{'Accept-Profile':'private'});
  record('private schema not exposed through Data API',privateTable.status===406&&privateTable.body.code==='PGRST106');
  record('anonymous direct RPC denied',[401,403].includes((await raw(null,'rpc/read_development_paper',{p_request_id:command.requestId})).status));
  record('direct RPC cross-user read hidden',(await raw(other,'rpc/read_development_paper',{p_request_id:command.requestId})).body.status==='not_found');
  const rawBad=await raw(owner,'rpc/mutate_development_paper',{p_operation:'append_note',p_request_id:command.requestId,p_mutation_id:randomUUID(),p_expected_revision:3,p_details:{id:'raw-blank',kind:'plan_note',note:'\n\t\u00a0\uFEFF'}});
  record('direct RPC cannot bypass Unicode validation',rawBad.status===400&&rawBad.body.code==='22023');
  const rawOwner=await raw(owner,'rpc/mutate_development_paper',{p_operation:'create',p_request_id:randomUUID(),p_mutation_id:randomUUID(),p_expected_revision:0,p_details:{...command.details,userId:users[1].id}});
  record('direct RPC cannot inject ownership',rawOwner.status===400&&rawOwner.body.code==='22023');
  record('missing source remains unavailable',(await api(owner,{...create(),details:{...command.details,sourceVersionId:randomUUID()}})).body.status==='source_unavailable');
  const final=await api(owner,undefined,query(command.requestId));
  record('final persisted state has one cancel and two notes',final.body.trading.request.status==='cancelled'&&final.body.trading.revision===2&&final.body.journal.revision===3&&final.body.journal.context.journal.length===2);
  writeFileSync(reportPath,JSON.stringify({base,project_ref:config.projectRef,checked_at:new Date().toISOString(),assertions_passed:checks.length,checks},null,2));
  console.log(`${checks.length} real development paper HTTP assertions passed.`);
} finally { for(const ctx of contexts) await ctx.client.auth.signOut({scope:'global'}); }
