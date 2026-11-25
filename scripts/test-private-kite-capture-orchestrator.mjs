import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const temp=mkdtempSync(join(tmpdir(),"nivedge-private-orchestrator-"));
try{
 const compile=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/brokers/private-kite-capture-orchestrator.ts","--target","ES2022","--module","commonjs","--rootDir","src","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000});
 if(compile.error)throw compile.error;
 assert.equal(compile.status,0,compile.stdout+compile.stderr);
 const require=createRequire(import.meta.url);
 const {capturePrivateKiteEvidence:capture}=require(join(temp,"modules/brokers/private-kite-capture-orchestrator.js"));
 const {createPrivateReadCredentialStore:create}=require(join(temp,"modules/brokers/private-read-credential-store.js"));
 const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const t=Date.parse("2026-11-25T10:00:00Z");
 const scope={ownerId:id(1),connectionId:id(2),approvalId:id(3),providerAccountId:"FIXTURE1",sourceReference:"fixture",tradingDate:"2026-11-25",expiresAtMs:t+60000};
 const identity={userId:id(1),connectionId:id(2),providerCode:"zerodha_kite"};
 const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 let saved,revision=1,approved=true,reads=0,writes=0,network=[],apiCalls=0;
 const credential="fixture_token",apiKey="fixture_api";
 const db={projectRef:"pnnnujpxugsuiqmcatcz",async query(sql,params){
   assert.ok(!JSON.stringify(params).includes(credential));
   if(sql.includes("replace_broker_read_credential")){
     revision++;saved={keyVersion:params[4],nonceHex:params[5],ciphertextHex:params[6],expiresAtMs:params[7],revision:String(revision)};return [{status:"stored"}];
   }
   if(sql.includes("read_broker_read_credential")){reads++;return saved?[{...saved}]:[];}
   writes++;
   assert.match(sql,/record_revision_bound_broker_capture/);
   assert.deepEqual(params.slice(0,4),[id(3),id(1),id(2),"FIXTURE1"]);
   assert.equal(params[4],String(revision));
   const payload=JSON.parse(params[5]);assert.equal(payload.trades.length,1);assert.equal(payload.publicPerformanceAllowed,false);
   assert.match(payload.digest,/^[a-f0-9]{64}$/);assert.equal(payload.scope.ownerId,id(1));
   return [{receipt:{status:"recorded",captureId:id(4),storageDigest:"a".repeat(64)}}];
 }};
 const store=create(db,async()=>key,async()=>approved,()=>t);
 assert.equal(await store.replace({...identity,keyVersion:"fixture-v1",expiresAtMs:t+60000},1,credential),"stored");
 const common={exchange:"NSE",tradingsymbol:"FIXTURE",instrument_token:42,transaction_type:"BUY",product:"CNC"};
 const order={...common,order_id:"order1",exchange_order_id:"exchange1",quantity:10,filled_quantity:10,status:"COMPLETE"};
 const trade={...common,trade_id:"trade1",order_id:"order1",exchange_order_id:"exchange1",quantity:10,average_price:100.25,fill_timestamp:"2026-11-25 14:30:00"};
 const wrap=data=>Response.json({status:"success",data});
 const transport=async(url,init)=>{
   const path=new URL(url).pathname;network.push(path);
   assert.equal(init.method,"GET");assert.equal(init.headers.Authorization,"token "+apiKey+":"+credential);
   return wrap(path==="/user/profile"?{user_id:"FIXTURE1",broker:"ZERODHA"}:path==="/orders"?[order]:[trade]);
 };
 const deps={database:db,credentials:store,resolveApiKey:async()=>{apiCalls++;return apiKey;},checkCurrentApproval:async()=>approved,
   checkCredentialRevision:async(s,r)=>s.connectionId===id(2)&&r===revision,transport,now:()=>t};
 assert.deepEqual(await capture(scope,deps),{status:"recorded",captureId:id(4),storageDigest:"a".repeat(64)});
 assert.deepEqual(network,["/user/profile","/orders","/trades","/user/profile"]);assert.equal(writes,1);assert.equal(reads,2);
 assert.equal(apiCalls,1);
 const previous=reads;approved=false;network=[];
 assert.deepEqual(await capture(scope,deps),{status:"denied"});assert.equal(reads,previous);assert.equal(network.length,0);approved=true;
 assert.deepEqual(await capture(scope,{...deps,database:{...db,projectRef:"other"}}),{status:"denied"});assert.equal(network.length,0);
 assert.deepEqual(await capture(scope,{...deps,resolveApiKey:async()=>null}),{status:"credential_unavailable"});assert.equal(network.length,0);
 assert.deepEqual(await capture(scope,{...deps,checkCredentialRevision:async()=>false}),{status:"denied"});assert.equal(network.length,0);
 const changed={...deps,transport:async(url,init)=>{const response=await transport(url,init);if(new URL(url).pathname==="/orders")revision++;return response;}};
 assert.deepEqual(await capture(scope,changed),{status:"denied"});assert.deepEqual(network,["/user/profile","/orders"]);assert.equal(writes,1);
 revision--;network=[];
 const mismatched={...deps,transport:async()=>wrap({user_id:"WRONG",broker:"ZERODHA"})};
 assert.deepEqual(await capture(scope,mismatched),{status:"account_mismatch"});assert.equal(writes,1);
 let attempts=0;
 const uncertain={...deps,database:{...db,query:async()=>{attempts++;throw Error("lost receipt fixture");}}};
 assert.deepEqual(await capture(scope,uncertain),{status:"write_unconfirmed"});assert.equal(attempts,2); // one write plus one read-only receipt check, never another mutation
 console.log("Private capture orchestration: encrypted fixture credentials, fixed read paths, source binding, verified capture persistence, revocation, revision change and uncertain receipt passed.");
}finally{rmSync(temp,{recursive:true,force:true});}
