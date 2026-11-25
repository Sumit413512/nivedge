import assert from "node:assert/strict";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const temp=mkdtempSync(join(tmpdir(),"nivedge-scoped-broker-runtime-"));
try{
 const config=join(temp,"tsconfig.json");
 writeFileSync(config,JSON.stringify({extends:resolve("tsconfig.json"),compilerOptions:{noEmit:false,incremental:false,module:"Node16",moduleResolution:"Node16",rootDir:resolve("src"),outDir:temp},files:[resolve("src/modules/brokers/scoped-broker-runtime-database.ts")],include:[],exclude:[]}));
 const compile=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"-p",config],{encoding:"utf8",timeout:60000});
 assert.equal(compile.status,0,compile.stdout+compile.stderr);
 const require=createRequire(import.meta.url),load=n=>require(join(temp,"modules/brokers",n+".js"));
 const {createScopedBrokerRuntimeDatabase:create}=load("scoped-broker-runtime-database");
 const {privateBrokerStateStatements:state}=load("private-authorization-state-store");
 const {privateBrokerCredentialStatements:credential}=load("private-read-credential-store");
 const {privateBrokerCaptureStatements:capture}=load("private-kite-capture-store");
 const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const owner=id(1),session=id(2),connection=id(3),approval=id(4);
 const now=1800000000000,provider="zerodha_kite",scope={ownerId:owner,providerCode:provider,connectionId:connection,approvalId:approval,providerAccountId:"FIXTURE1"};
 let clock=now,approved=true,aal="aal2",claimsCalls=0,userCalls=0,transactions=0,commits=0,rollbacks=0,failCommit=false,expireBeforeQuery=false,log=[];
 const auth={async getUser(){userCalls++;return {data:{user:{id:owner,app_metadata:{nivedge_development:approved}}},error:null};},async getClaims(){claimsCalls++;return {data:{claims:{sub:owner,session_id:session,aal,exp:now/1000+3600,app_metadata:{nivedge_development:true,other:"fixture-private"},email:"fixture@example.test",user_metadata:{private:"fixture"},amr:[{method:"totp",timestamp:now/1000,extra:"fixture-private"}]}},error:null};}};
 const executor={projectRef:"pnnnujpxugsuiqmcatcz",async transaction(work){
   transactions++;const tx={async query(statement,params){log.push({statement,params:[...params]});
      if(statement.includes("set_config")&&expireBeforeQuery)clock+=31000;
      return statement.includes("runtime_")&&statement.startsWith("select")?[{status:"fixture"}]:[];
   }};
   try{const r=await work(tx);if(failCommit)throw Error("fixture lost commit receipt");commits++;return r;}
   catch(e){rollbacks++;throw e;}
 }};
 const db=create(auth,scope,executor,()=>clock);
 const p=[owner,connection,provider],captureArgs=[approval,owner,connection,"FIXTURE1","2","{}"];
 for(const [statement,parameters,expected] of [
  [state.issue,["a".repeat(64),owner,session,provider,String(now),String(now+300000)],"runtime_issue_broker_state"],
  [state.consume,["a".repeat(64),owner,session,provider,String(now)],"runtime_consume_broker_state"],
  [credential.read,p,"runtime_read_broker_credential"],
  [credential.replace,[...p,"1","fixture-v1","a".repeat(24),"b".repeat(34),String(now+60000)],"runtime_replace_broker_credential"],
  [credential.disable,p,"runtime_disable_broker_connection"],
  [capture.record,captureArgs,"runtime_record_broker_capture"],
  [capture.recover,captureArgs,"runtime_recover_broker_capture"]
 ]){
   log=[];await db.query(statement,parameters);
   assert.deepEqual(log.slice(0,3).map(x=>x.statement),["set local statement_timeout = '8s'","set local lock_timeout = '2s'","set local role nivedge_broker_runtime"]);
   assert.match(log[3].statement,/set_config\('request.jwt.claims',\$1::text,true\)/);
   assert.deepEqual(JSON.parse(log[3].params[0]),{sub:owner,session_id:session,aal:"aal2",exp:now/1000+3600,app_metadata:{nivedge_development:true},amr:[{method:"totp",timestamp:now/1000}]});
   assert.ok(log[4].statement.includes(expected));assert.equal(log[4].params[0],session);
   assert.equal(log.length,5);
 }
 assert.equal(transactions,7);assert.equal(commits,7);assert.equal(userCalls,7);assert.equal(claimsCalls,7);
 for(const [statement,params] of [["select * from private.broker_read_credentials",[]],[credential.read,[id(9),connection,provider]],[credential.read,[owner,id(9),provider]],[capture.record,[id(9),...captureArgs.slice(1)]],[capture.recover,[...captureArgs.slice(0,3),"WRONG",...captureArgs.slice(4)]],[state.issue,["a".repeat(64),owner,id(9),provider,String(now),String(now+300000)]]])await assert.rejects(db.query(statement,params),/denied/);
 assert.equal(transactions,7);
 approved=false;await assert.rejects(db.query(credential.read,p),/denied/);approved=true;
 aal="aal1";await assert.rejects(db.query(credential.read,p),/denied/);aal="aal2";
 assert.equal(transactions,7);
 failCommit=true;await assert.rejects(db.query(credential.disable,p),/unconfirmed/);failCommit=false;
 assert.equal(transactions,8);assert.equal(rollbacks,1);
 expireBeforeQuery=true;log=[];await assert.rejects(db.query(capture.record,captureArgs),/unconfirmed/);
 assert.equal(log.length,4);assert.equal(transactions,9);assert.equal(rollbacks,2);
 assert.throws(()=>create(auth,scope,{...executor,projectRef:"not-nivedge"}),/denied/);
 console.log("Scoped broker runtime adapter: exact seven operations, per-operation verified MFA, minimized transaction claims, owner/session/account scope, commit uncertainty, deadline and arbitrary SQL denial passed.");
}finally{rmSync(temp,{recursive:true,force:true});}
