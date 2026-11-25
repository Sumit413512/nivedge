import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname,join} from "node:path";
import {openFixtureExecutionStore} from "./fixture-execution-store.mjs";
const [path,operation]=process.argv.slice(2);
const store=openFixtureExecutionStore(path);
try{
 const root=dirname(path);
 const {createFixtureExecutionRehearsal:create}=createRequire(import.meta.url)(join(root,"modules/brokers/fixture-execution-rehearsal.js"));
 const {intent,confirmation,permits,consumedAt,dispatchAt}=JSON.parse(readFileSync(join(root,"fixture-input.json"),"utf8"));
 const owner=intent.userId,id=intent.id;
 const service=create(store);
 if(operation==="register"){service.register(intent,confirmation);console.log("registered");}
 else if(operation==="dispatch"){
   try{service.dispatch(owner,id,1,"fixture-attempt",consumedAt,dispatchAt,permits);console.log("reserved");}
   catch(e){if(!/revision conflict|already reserved/.test(e.message))throw e;console.log("conflict");}
 }else if(operation==="crash-after-reserve"){
   service.dispatch(owner,id,1,"fixture-attempt",consumedAt,dispatchAt,permits);
   // Deliberately bypass cleanup and receipt delivery after the SQLite commit.
   process.kill(process.pid,"SIGKILL");
 }else if(operation==="recover"){
   assert.equal(service.read(owner,id).dispatches,1);
   assert.equal(service.read("fixture-other",id),null);
   assert.throws(()=>service.dispatch(owner,id,2,"fixture-attempt-2",consumedAt,dispatchAt,permits));
   const unknown=service.observe(owner,id,2,"2026-09-28T10:05:00+05:30","timeout");
   assert.equal(unknown.intent.status,"unknown_reconciling");console.log("recovered");
 }else if(operation==="reconcile"){
   assert.equal(service.read(owner,id).intent.status,"unknown_reconciling");
   const result=service.reconcile(owner,id,3,"2026-09-28T10:06:00+05:30","filled");
   assert.equal(result.intent.status,"filled");assert.equal(result.dispatches,1);console.log("reconciled");
 }else throw Error("Unknown local fixture operation.");
}finally{store.close();}
