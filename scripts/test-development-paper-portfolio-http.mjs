import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServerClient} from '@supabase/ssr';
const [base,privatePath,statePath,expected,reportPath]=process.argv.slice(2);
assert.ok(['http://127.0.0.1:3100','https://nivedge.jagtapsumit192005.workers.dev'].includes(base));
assert.ok(['open_unmarked','open_marked','closed'].includes(expected));assert.ok(privatePath&&statePath&&reportPath);
const config=JSON.parse(readFileSync('config/development-supabase.json'));assert.equal(config.projectRef,'pnnnujpxugsuiqmcatcz');
const {users}=JSON.parse(readFileSync(privatePath)),{requestId}=JSON.parse(readFileSync(statePath));
const checks=[],contexts=[],check=(name,condition)=>{assert.ok(condition,name);checks.push({name,passed:true});};
const temp=mkdtempSync(join(tmpdir(),'nivedge-portfolio-http-'));
try {
  const compilation=spawnSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'src/modules/paper-trading/development-portfolio.ts','--target','ES2022','--module','commonjs','--strict','--skipLibCheck','--ignoreConfig','--outDir',temp],{encoding:'utf8'});
  assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
  const {decodeDevelopmentPortfolioSnapshot:decode,projectDevelopmentPortfolio:project}=createRequire(import.meta.url)(join(temp,'modules/paper-trading/development-portfolio.js'));
  async function login(user){const jar=new Map();const client=createServerClient(config.url,config.publishableKey,{auth:{autoRefreshToken:false,detectSessionInUrl:false},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:cs=>cs.forEach(c=>c.value?jar.set(c.name,c.value):jar.delete(c.name))}});contexts.push(client);assert.equal((await client.auth.signInWithPassword({email:user.email,password:user.password})).error,null);return jar;}
  async function get(jar,path='/api/development/paper/portfolio'){const response=await fetch(base+path,{headers:jar?{Cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}:{},signal:AbortSignal.timeout(30000)});check('private/no-store',/private/.test(response.headers.get('cache-control'))&&/no-store/.test(response.headers.get('cache-control')));check('cookie variation',/cookie/i.test(response.headers.get('vary')));return{status:response.status,body:await response.json()};}
  check('anonymous denied',(await get(null)).status===401);
  const owner=await login(users[0]),other=await login(users[1]),unapproved=await login(users[2]);
  check('unapproved denied',(await get(unapproved)).status===403);
  check('query injection denied',(await get(owner,'/api/development/paper/portfolio?userId='+users[1].id)).status===400);
  const otherResult=await get(other);check('other owner accepted',otherResult.status===200);check('other owner cannot see target',!decode(otherResult.body,users[1].id).items.some(row=>row.request.id===requestId));
  let current=await get(owner);check('owner overview accepted',current.status===200);
  let snapshot=decode(current.body,users[0].id),portfolio=await project(snapshot,users[0].id);
  const deadline=Date.now()+(process.env.NIVEDGE_WAIT_FOR_PORTFOLIO_MARK==='1'?300000:0);
  while(expected==='open_marked'&&!portfolio.openTrades.some(row=>row.requestId===requestId&&row.mark.status==='fresh')&&Date.now()<deadline){await new Promise(resolve=>setTimeout(resolve,250));current=await get(owner);assert.equal(current.status,200);snapshot=decode(current.body,users[0].id);portfolio=await project(snapshot,users[0].id);}
  check('target included exactly once',snapshot.items.filter(row=>row.request.id===requestId).length===1);
  check('all rows match owner',snapshot.items.every(row=>row.request.userId===users[0].id));
  check('all six states accounted for',portfolio.openTrades.length+portfolio.closedTrades.length+portfolio.pendingRequests.length+portfolio.terminalRequests.length===snapshot.items.length);
  const row=[...portfolio.openTrades,...portfolio.closedTrades].find(row=>row.requestId===requestId);
  if(expected==='closed'){
    check('closed result projected',row?.kind==='closed');
    check('net reconciles with charges',Math.abs(row.netRealizedPnl-(row.grossRealizedPnl-row.totalSimulatedCharges))<1e-9);
    check('exit reason preserved',['manual','target','stop_loss'].includes(row.exitReason));
    check('closed row has no current mark',!snapshot.quotes.some(item=>item.requestId===requestId));
  } else {
    check('open result projected',row?.kind==='open');
    check('freshness state exact',row.mark.status===(expected==='open_marked'?'fresh':'market_data_unavailable'));
    check('unknown marks never become zero',expected==='open_marked'?Number.isFinite(row.mark.netPnlToDate):portfolio.summary.netTotalPnlToDate===null);
  }
  writeFileSync(reportPath,JSON.stringify({base,expected,requestId,passed:checks.length,checks},null,2));console.log(`Portfolio HTTP ${expected}: ${checks.length} assertions passed.`);
} finally {await Promise.allSettled(contexts.map(client=>client.auth.signOut({scope:'local'})));rmSync(temp,{recursive:true,force:true});}
