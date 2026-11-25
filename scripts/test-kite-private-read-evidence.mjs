import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const temp=mkdtempSync(join(tmpdir(),"nivedge-kite-private-read-"));
try{
  const compilation=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/brokers/kite-private-read-evidence.ts","--target","ES2022","--module","commonjs","--rootDir","src","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000,windowsHide:true});
  if(compilation.error)throw compilation.error;
  assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
  const {readPrivateKiteEvidence:read}=createRequire(import.meta.url)(join(temp,"modules/brokers/kite-private-read-evidence.js"));
  const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
  const t=Date.parse("2026-11-25T10:00:00Z");
  const scope={ownerId:id(1),connectionId:id(2),approvalId:id(3),providerAccountId:"FIXTURE01",sourceReference:"fixture-capture",tradingDate:"2026-11-25",expiresAtMs:t+60000};
  const credentials={apiKey:"fixture_api",accessToken:"fixture_token"};
  const common={exchange:"NSE",tradingsymbol:"FIXTURE",instrument_token:42,transaction_type:"BUY",product:"CNC"};
  const order={...common,order_id:"order-1",exchange_order_id:"exchange-1",quantity:10,filled_quantity:10,status:"COMPLETE"};
  const trade={...common,trade_id:"trade-1",order_id:"order-1",exchange_order_id:"exchange-1",quantity:10,average_price:100.25,fill_timestamp:"2026-11-25 14:30:00"};
  const wrap=data=>Response.json({status:"success",data});
  let calls=[],checks=0;
  const fixture=async(url,init)=>{
    const u=new URL(url);calls.push(u.pathname);
    assert.equal(u.origin,"https://api.kite.trade");assert.equal(u.search,"");
    assert.equal(init.method,"GET");assert.equal(init.redirect,"error");assert.equal(init.credentials,"omit");
    assert.equal(init.headers.Authorization,"token fixture_api:fixture_token");
    assert.equal(init.headers["X-Kite-Version"],"3");
    assert.ok(init.signal instanceof AbortSignal);
    return wrap(u.pathname==="/user/profile"?{user_id:"FIXTURE01",broker:"ZERODHA",email:"private-fixture@example.test"}:u.pathname==="/orders"?[order]:[trade]);
  };
  const approve=async value=>{checks++;assert.deepEqual(value,scope);return true;};
  const run=(transport=fixture,approval=approve,clock=()=>t,input=scope,creds=credentials)=>read(input,creds,approval,transport,clock);
  const result=await run();
  assert.equal(result.status,"ready");assert.equal(result.evidence.trades.length,1);
  assert.equal(result.evidence.sourceCoverage,"unknown");assert.equal(result.evidence.publicPerformanceAllowed,false);
  assert.deepEqual(calls,["/user/profile","/orders","/trades","/user/profile"]);
  assert.equal(checks,6);
  assert.ok(!JSON.stringify(result).includes("fixture_token"));assert.ok(!JSON.stringify(result).includes("private-fixture@"));
  calls=[];assert.equal((await run(fixture,async()=>false)).status,"denied");assert.equal(calls.length,0);
  let n=0;assert.equal((await run(fixture,async()=>++n<3)).status,"denied");assert.deepEqual(calls,["/user/profile","/orders"]);
  calls=[];assert.equal((await run(fixture,approve,()=>t+60000)).status,"denied");assert.equal(calls.length,0);
  assert.equal((await run(fixture,approve,()=>t,scope,{...credentials,accessToken:"bad\nvalue"})).status,"denied");
  assert.equal((await run(async()=>wrap({user_id:"OTHER",broker:"ZERODHA"}))).status,"account_mismatch");
  let profiles=0;
  assert.equal((await run(async(url,init)=>new URL(url).pathname==="/user/profile"&&++profiles===2?wrap({user_id:"OTHER",broker:"ZERODHA"}):fixture(url,init))).status,"account_mismatch");
  for(const [code,status] of [[401,"reauthorization_required"],[403,"reauthorization_required"],[429,"rate_limited"],[500,"unavailable"]]){
    let attempts=0;
    const failure=await run(async()=>{attempts++;return new Response("private token error",{status:code});});
    assert.deepEqual(failure,{status});assert.equal(attempts,1);
  }
  assert.deepEqual(await run(async()=>{throw Error("secret fixture");}),{status:"unavailable"});
  assert.equal((await run(async()=>new Response("x",{headers:{"content-type":"text/html"}}))).status,"invalid_evidence");
  assert.equal((await run(async()=>new Response("x".repeat(2*1024*1024+1),{headers:{"content-type":"application/json"}}))).status,"invalid_evidence");
  assert.equal((await run(async(url,init)=>new URL(url).pathname==="/trades"?wrap([{...trade,order_id:"other"}]):fixture(url,init))).status,"invalid_evidence");
  console.log("Private Kite read transport fixtures passed: account binding, current approvals, bounded GETs, expiry, failures, normalization and no retry.");
}finally{rmSync(temp,{recursive:true,force:true});}
