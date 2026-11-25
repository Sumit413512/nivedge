import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const temp=mkdtempSync(join(tmpdir(),"nivedge-capture-store-"));
try{
 const compilation=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/brokers/private-kite-capture-store.ts","--target","ES2022","--module","commonjs","--rootDir","src","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000,windowsHide:true});
 if(compilation.error)throw compilation.error;
 assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
 const require=createRequire(import.meta.url);
 const {normalizeKiteEquityEvidence:normalize}=require(join(temp,"modules/brokers/kite-evidence-normalizer.js"));
 const {verifyNormalizedKiteCapture:verify,persistPrivateKiteCapture:persist}=require(join(temp,"modules/brokers/private-kite-capture-store.js"));
 const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const time=Date.parse("2026-11-25T10:00:00Z");
 const scope={ownerId:id(1),connectionId:id(2),approvalId:id(3),providerAccountId:"FIXTURE1",sourceReference:"fixture",tradingDate:"2026-11-25",expiresAtMs:time+60000};
 const common={exchange:"NSE",tradingsymbol:"FIXTURE",instrument_token:42,transaction_type:"BUY",product:"CNC"};
 const order={...common,order_id:"order1",exchange_order_id:"exchange1",quantity:10,filled_quantity:10,status:"COMPLETE"};
 const trade={...common,trade_id:"trade1",order_id:"order1",exchange_order_id:"exchange1",quantity:10,average_price:100.25,fill_timestamp:"2026-11-25 14:30:00"};
 const e=await normalize({...scope,capturedAt:new Date(time).toISOString()},{status:"success",data:[order,order]},{status:"success",data:[trade]});
 assert.deepEqual(await verify(e,scope),e);
 for(const bad of [
 {...e,digest:"a".repeat(64)},{...e,orders:[{...e.orders[0],access_token:"fixture-secret"}]},
 {...e,trades:[{...e.trades[0],fillPricePaise:100}]},{...e,orders:[e.orders[0],e.orders[0]]},
 {...e,reconciliation:[{...e.reconciliation[0],evidencedQuantity:9}]},{...e,coverage:{...e.coverage,reportedFilledOrders:2}},
 {...e,scope:{...e.scope,ownerId:id(9)}},{...e,publicPerformanceAllowed:true},{...e,duplicateOrderRows:2000}])
   await assert.rejects(verify(bad,scope),TypeError);
 let calls=0;
 const receipt={status:"recorded",captureId:id(5),storageDigest:"b".repeat(64)};
 const db={projectRef:"pnnnujpxugsuiqmcatcz",async query(sql,params){
   calls++;assert.match(sql,/record_broker_evidence_capture\(\$1/);
   assert.deepEqual(params.slice(0,4),[scope.approvalId,scope.ownerId,scope.connectionId,scope.providerAccountId]);
   assert.deepEqual(JSON.parse(params[4]),e);return [{receipt}];
 }};
 assert.deepEqual(await persist(db,scope,e,()=>time),receipt);
 assert.deepEqual(await persist({...db,projectRef:"other"},scope,e,()=>time),{status:"denied"});
 assert.deepEqual(await persist(db,scope,e,()=>scope.expiresAtMs),{status:"denied"});
 assert.deepEqual(await persist(db,scope,{...e,digest:"x"},()=>time),{status:"invalid_evidence"});
 assert.equal(calls,1);
 for(const status of ["denied","capture_conflict"])assert.deepEqual(await persist({...db,query:async()=>[{receipt:{status}}]},scope,e,()=>time),{status});
 for(const rows of [[],null,[{receipt:{...receipt,storageDigest:"bad"}}],[{receipt},{receipt}],[{receipt:{...receipt,private:"secret"}}]])
   assert.deepEqual(await persist({...db,query:async()=>rows},scope,e,()=>time),{status:"write_unconfirmed"});
 let attempted=0;
 assert.deepEqual(await persist({...db,query:async()=>{attempted++;throw Error("fixture failure");}},scope,e,()=>time),{status:"write_unconfirmed"});
 assert.equal(attempted,1);
 console.log("Private capture integrity reconstruction and exact-scope persistence fixture tests passed.");
}finally{rmSync(temp,{recursive:true,force:true});}
