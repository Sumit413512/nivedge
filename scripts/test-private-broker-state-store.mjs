import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const temp=mkdtempSync(join(tmpdir(),"nivedge-state-store-"));
try{
 const compilation=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/brokers/private-authorization-state-store.ts","--target","ES2022","--module","commonjs","--rootDir","src","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000,windowsHide:true});
 if(compilation.error)throw compilation.error;
 assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
 const {createPrivateBrokerStateStore:create}=createRequire(import.meta.url)(join(temp,"modules/brokers/private-authorization-state-store.js"));
 const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const record={digest:"a".repeat(64),userId:id(1),sessionId:id(2),providerCode:"zerodha_kite",issuedAtMs:1800000000000,expiresAtMs:1800000300000};
 const expected={...record,nowMs:record.issuedAtMs+1000};
 let calls=0;
 const fixture={projectRef:"pnnnujpxugsuiqmcatcz",async query(sql,params){
   calls++;
   assert.ok(!sql.includes(record.digest)&&!sql.includes(record.userId));
   assert.deepEqual(params.slice(0,4),[record.digest,record.userId,record.sessionId,record.providerCode]);
   if(params.length===6){assert.ok(sql.includes("issue_broker_authorization_state"));return [{issued:true}];}
   assert.ok(sql.includes("consume_broker_authorization_state"));return [{...record,issuedAtMs:String(record.issuedAtMs),expiresAtMs:String(record.expiresAtMs)}];
 }};
 const store=create(fixture);
 assert.equal(await store.insert(record),true);
 assert.deepEqual(await store.consume(expected),record);
 assert.equal(calls,2);
 assert.throws(()=>create({...fixture,projectRef:"not-nivedge"}),/Dedicated/);
 await assert.rejects(store.insert({...record,digest:"bad"}),TypeError);
 await assert.rejects(store.insert({...record,expiresAtMs:0}),TypeError);
 assert.equal(calls,2);
 assert.equal(await create({...fixture,query:async()=>[]}).consume(expected),null);
 assert.equal(await create({...fixture,query:async()=>[{issued:false}]}).insert(record),false);
 for(const result of [null,[],[{issued:"true"}],[{issued:true},{issued:true}]])
   await assert.rejects(create({...fixture,query:async()=>result}).insert(record));
 for(const result of [null,[record,record],[{...record,userId:id(3)}],[{...record,providerCode:"upstox"}],[{...record,expiresAtMs:0}]])
   await assert.rejects(create({...fixture,query:async()=>result}).consume(expected));
 const draft=readFileSync("supabase/drafts/006_private_broker_authorization_state.sql","utf8");
 const rehearsal=readFileSync("supabase/tests/private_broker_authorization_state_rehearsal.sql","utf8");
 assert.ok(draft.includes("NOT AN EXECUTABLE MIGRATION")&&draft.trim().endsWith("rollback;"));
 assert.ok(rehearsal.startsWith(draft.slice(0,draft.lastIndexOf("rollback;")))&&rehearsal.trim().endsWith("rollback;"));
 assert.ok(!draft.toLowerCase().includes("security definer set"));
 console.log("Private state adapter parameterization, scope, receipt and draft isolation checks passed.");
}finally{rmSync(temp,{recursive:true,force:true});}
