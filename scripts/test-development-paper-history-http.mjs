import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createServerClient} from '@supabase/ssr';
import {ids} from './development-paper-rehearsal.mjs';
const [base,fixturePath,reportPath]=process.argv.slice(2);
assert.ok(['http://127.0.0.1:3100','https://nivedge.jagtapsumit192005.workers.dev'].includes(base));assert.ok(fixturePath&&reportPath);
const config=JSON.parse(readFileSync('config/development-supabase.json'));assert.equal(config.projectRef,'pnnnujpxugsuiqmcatcz');
const {users}=JSON.parse(readFileSync(fixturePath));const contexts=[];const checks=[];
const record=(name,condition)=>{assert.ok(condition,name);checks.push({name,passed:true});};
const cookies=ctx=>[...ctx.jar].map(([k,v])=>`${k}=${v}`).join('; ');
async function context(user){const jar=new Map();const client=createServerClient(config.url,config.publishableKey,{auth:{autoRefreshToken:false,detectSessionInUrl:false},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:cs=>cs.forEach(c=>c.value?jar.set(c.name,c.value):jar.delete(c.name))}});const ctx={client,jar};contexts.push(ctx);assert.equal((await client.auth.signInWithPassword({email:user.email,password:user.password})).error,null);return ctx;}
async function history(ctx,query=''){
const response=await fetch(`${base}/api/development/paper/history${query}`,{headers:ctx?{Cookie:cookies(ctx)}:{},cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(30000)});
record(`private history response ${checks.length}`,/private/.test(response.headers.get('cache-control')??'')&&/no-store/.test(response.headers.get('cache-control')??''));
return{status:response.status,body:await response.json()};}
async function create(ctx,requestId=randomUUID()){
const response=await fetch(`${base}/api/development/paper`,{method:'POST',headers:{Cookie:cookies(ctx),Origin:base,'Content-Type':'application/json'},body:JSON.stringify({operation:'create',requestId,mutationId:randomUUID(),expectedRevision:null,details:{sourceVersionId:ids.version,side:'buy',quantity:50,expiresAt:new Date(Date.now()+2700000).toISOString()}}),signal:AbortSignal.timeout(30000)});
assert.equal(response.status,200);assert.equal((await response.json()).status,'applied');return requestId;}
try{
record('anonymous history denied',(await history(null)).status===401);
const [owner,other,unapproved]=await Promise.all(users.map(context));
record('unapproved history denied',(await history(unapproved)).status===403);
record('owner empty history explicit',(await history(owner)).body.items.length===0);
record('other empty history explicit',(await history(other)).body.items.length===0);
for(const query of ['?cursor=','?cursor=bad','?cursor='+ 'a'.repeat(257),'?userId='+users[1].id,'?limit=500','?cursor=a&cursor=b'])record(`invalid history query ${query.slice(0,30)}`,(await history(owner,query)).status===400);
const seeded=[];
for(let i=0;i<23;i++)seeded.push(await create(owner));
await create(other,seeded[0]);
const first=await history(owner);
record('first page bounded to20',first.status===200&&first.body.items.length===20&&typeof first.body.nextCursor==='string');
record('history summaries scoped to current user',first.body.items.every(item=>item.userId===users[0].id));
record('summary omits journal content and source details',first.body.items.every(item=>!('context'in item)&&!('setupSnapshot'in item)&&!('note'in item)));
const nextQuery='?cursor='+encodeURIComponent(first.body.nextCursor);
const second=await history(owner,nextQuery);
record('last page has3 items and no next cursor',second.body.items.length===3&&second.body.nextCursor===null);
const combined=[...first.body.items,...second.body.items].map(item=>item.requestId);
record('all records returned exactly once',new Set(combined).size===23&&seeded.every(id=>combined.includes(id)));
const repeated=await history(owner,nextQuery);
record('same cursor is deterministic',JSON.stringify(repeated.body.items.map(item=>item.requestId))===JSON.stringify(second.body.items.map(item=>item.requestId)));
const inserted=await create(owner);
const stable=await history(owner,nextQuery);
record('newer insert does not shift older page',JSON.stringify(stable.body.items.map(item=>item.requestId))===JSON.stringify(second.body.items.map(item=>item.requestId)));
record('refresh includes newest insert',(await history(owner)).body.items[0].requestId===inserted);
const otherPage=await history(other);
record('same request ID under another owner remains isolated',otherPage.body.items.length===1&&otherPage.body.items[0].userId===users[1].id&&otherPage.body.items[0].requestId===seeded[0]);
record('cursor cannot widen another account scope',(await history(other,nextQuery)).body.items.every(item=>item.userId===users[1].id));
const page=await fetch(`${base}/development/paper`,{headers:{Cookie:cookies(owner)},redirect:'manual'});
record('approved paper workspace renders',page.status===200&&(await page.text()).includes('Saved paper plans'));
const signedOut=await fetch(`${base}/development/paper`,{redirect:'manual'});
record('signed-out workspace redirects to sign in',[303,307].includes(signedOut.status)&&(signedOut.headers.get('location')??'').endsWith('/development'));
const limit=await owner.client.rpc('list_development_paper',{p_before_created_at:'',p_before_request_id:'00000000-0000-0000-0000-000000000000',p_limit:51});
record('direct RPC oversized page rejected',limit.error?.code==='22023');
const denied=await unapproved.client.rpc('list_development_paper',{p_before_created_at:'',p_before_request_id:'00000000-0000-0000-0000-000000000000',p_limit:20});
record('direct RPC approval check enforced',denied.error?.code==='42501');
writeFileSync(reportPath,JSON.stringify({base,project_ref:config.projectRef,checked_at:new Date().toISOString(),assertions_passed:checks.length,owner_seed_count:24,other_seed_count:1,checks},null,2));
console.log(`${checks.length} real history HTTP assertions passed; disposable rows retained for browser QA.`);
}finally{for(const ctx of contexts)await ctx.client.auth.signOut({scope:'local'});}
