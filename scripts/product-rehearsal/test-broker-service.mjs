import assert from "node:assert/strict";
import {createHmac,randomBytes,randomUUID} from "node:crypto";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {createClient} from "@supabase/supabase-js";
import {sql} from "./fixtures.mjs";
import {createLocalRestrictedExecutor} from "./local-restricted-transaction-executor.mjs";

const api="http://127.0.0.1:55431";
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,api);
assert.equal(process.env.NEXT_PUBLIC_APP_ENV,"nivedge-product-rehearsal");
const temp=mkdtempSync(join(tmpdir(),"nivedge-broker-service-"));
const admin=createClient(api,process.env.NIVEDGE_PRODUCT_REHEARSAL_ADMIN_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const client=createClient(api,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const password=randomBytes(24).toString("hex"),email="broker-"+randomUUID()+"@example.test";
let owner;
const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
const uuid=value=>{assert.match(value,/^[a-f0-9-]{36}$/);return literal(value)+"::uuid";};
function totp(secret){
  let bits=0,value=0;const bytes=[];
  for(const char of secret.toUpperCase().replace(/=+$/,"")){
    const n="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char);assert.ok(n>=0);
    value=(value<<5)|n;bits+=5;if(bits>=8){bytes.push((value>>>(bits-8))&255);bits-=8;}
  }
  const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  const hash=createHmac("sha1",Buffer.from(bytes)).update(counter).digest();
  return String((hash.readUInt32BE(hash.at(-1)&15)&0x7fffffff)%1000000).padStart(6,"0");
}
try{
 const config=join(temp,"tsconfig.json");
 writeFileSync(config,JSON.stringify({extends:resolve("tsconfig.json"),compilerOptions:{noEmit:false,incremental:false,module:"Node16",moduleResolution:"Node16",rootDir:resolve("src"),outDir:temp},files:["verified-broker-service-session","private-authorization-state-store","private-read-credential-store","read-credential-key-resolver","private-kite-capture-orchestrator","scoped-broker-runtime-database"].map(n=>resolve("src/modules/brokers/"+n+".ts")),include:[],exclude:[]}));
 const compile=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"-p",config],{encoding:"utf8",timeout:60000});
 assert.equal(compile.status,0,compile.stdout+compile.stderr);
 const require=createRequire(import.meta.url),module=name=>require(join(temp,"modules/brokers",name+".js"));
 const {verifyBrokerServiceSession:verify}=module("verified-broker-service-session");
 const {issueBrokerAuthorizationState:issue,consumeBrokerAuthorizationState:consume}=module("authorization-state");
 const {createPrivateBrokerStateStore}=module("private-authorization-state-store");
 const {createPrivateReadCredentialStore}=module("private-read-credential-store");
 const {createBrokerReadKeyResolver}=module("read-credential-key-resolver");
 const {capturePrivateKiteEvidence:capture}=module("private-kite-capture-orchestrator");
 const {createScopedBrokerRuntimeDatabase:createDatabase}=module("scoped-broker-runtime-database");
 const executor=createLocalRestrictedExecutor();
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{nivedge_development:true}});
 assert.ok(!created.error&&created.data.user,"Fixture user creation failed");owner=created.data.user.id;
 assert.ok(!(await client.auth.signInWithPassword({email,password})).error);
 assert.equal(await verify(client.auth,owner,"zerodha_kite","connect"),null);
 const enrolled=await client.auth.mfa.enroll({factorType:"totp",friendlyName:"Disposable fixture"});
 assert.ok(!enrolled.error&&enrolled.data.totp?.secret,"Fixture MFA enrollment failed");
 const challenge=await client.auth.mfa.challenge({factorId:enrolled.data.id});assert.ok(!challenge.error);
 const elapsed=Date.now()%30000;if(elapsed>25000)await new Promise(r=>setTimeout(r,30000-elapsed+250));
 const verified=await client.auth.mfa.verify({factorId:enrolled.data.id,challengeId:challenge.data.id,code:totp(enrolled.data.totp.secret)});
 assert.ok(!verified.error,"Fixture MFA verification failed");
 // MFA verification may return before the SDK's request-scoped Auth state
 // has settled. Wait only for the same strict verified session gate, not a
 // weaker token or alternate authentication method.
 let session=null;
 for(let i=0;i<8&&!session;i++){
   session=await verify(client.auth,owner,"zerodha_kite","connect");
   if(!session)await new Promise(r=>setTimeout(r,250));
 }
 if(!session){
   const probe=await client.auth.getClaims();
   const c=probe.data?.claims;
   // Sanitized diagnostics only: no identities, tokens, secrets or raw claims.
   console.log("MFA gate diagnostic",JSON.stringify({claimsAvailable:!!c,aal:c?.aal??null,methods:Array.isArray(c?.amr)?c.amr.map(m=>m.method):[],sessionPresent:typeof c?.session_id==="string",approved:c?.app_metadata?.nivedge_development===true}));
 }
 assert.ok(session,"Verified fresh MFA session required");
 assert.equal(await verify(client.auth,randomUUID(),"zerodha_kite","connect"),null);
 assert.equal(sql("select count(*) from auth.sessions where id="+uuid(session.sessionId)+" and user_id="+uuid(owner)+" and aal='aal2';"),"1");
 const stateDatabase=createDatabase(client.auth,{ownerId:owner,providerCode:"zerodha_kite"},executor);
 const stateStore=createPrivateBrokerStateStore(stateDatabase);
 const wrongProviderStore=createPrivateBrokerStateStore(createDatabase(client.auth,{ownerId:owner,providerCode:"upstox"},executor));
 const issued=await issue(stateStore,session,Date.now());assert.equal(issued.status,"issued");
 assert.equal(sql("select count(*) from private.broker_authorization_states where user_id="+uuid(owner)+" and digest="+literal(issued.state)+";"),"0");
 assert.equal((await consume(wrongProviderStore,{...session,providerCode:"upstox"},issued.state,Date.now())).status,"denied");
 assert.equal((await consume(stateStore,session,issued.state,Date.now())).status,"consumed");
 assert.equal((await consume(stateStore,session,issued.state,Date.now())).status,"denied");
 const connection=randomUUID(),approval=randomUUID();
 sql("insert into private.broker_read_connections(id,owner_id,provider_code,provider_account_id,enabled) values("+uuid(connection)+","+uuid(owner)+",'zerodha_kite','FIXTURE1',true); insert into private.broker_evidence_capture_approvals(id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until,enabled) values("+uuid(approval)+","+uuid(owner)+","+uuid(connection)+",'zerodha_kite','FIXTURE1','local-synthetic-fixture',now()+interval '10 minutes',true);");
 const identity={userId:owner,connectionId:connection,providerCode:"zerodha_kite"};
 const database=createDatabase(client.auth,{ownerId:owner,providerCode:"zerodha_kite",connectionId:connection,approvalId:approval,providerAccountId:"FIXTURE1"},executor);
 await assert.rejects(database.query("select * from private.broker_read_credentials",[]),/denied/);
 const material=randomBytes(32);
 const keys=createBrokerReadKeyResolver(async()=>({activeVersion:"fixture-v1",decryptVersions:[]}),async()=>new Uint8Array(material));
 let rights=true;
 const store=createPrivateReadCredentialStore(database,keys,async(s,operation)=>{
   if(s.userId!==owner||s.connectionId!==connection||s.providerCode!=="zerodha_kite")return false;
   const verified=await verify(client.auth,owner,"zerodha_kite",operation==="disable"?"disconnect":"capture");
   return !!verified&&(operation==="disable"||rights);
 });
 const synthetic="fixture_only_token",expiry=Date.now()+120000;
 assert.equal(await store.replace({...identity,keyVersion:"fixture-v1",expiresAtMs:expiry},1,synthetic),"stored");
 const ciphertext=sql("select ciphertext_hex from private.broker_read_credentials where connection_id="+uuid(connection)+";");
 assert.match(ciphertext,/^[a-f0-9]+$/);assert.notEqual(ciphertext,Buffer.from(synthetic).toString("hex"));
 assert.deepEqual(await store.read(identity),{status:"ready",credential:synthetic,revision:2});
 const capturedAt=Date.now(),tradingDate=new Date(capturedAt+19800000).toISOString().slice(0,10);
 const filledAt=new Date(Math.floor(capturedAt/1000)*1000+19800000).toISOString().slice(0,19).replace("T"," ");
 const scope={ownerId:owner,connectionId:connection,approvalId:approval,providerAccountId:"FIXTURE1",sourceReference:"fixture-service",tradingDate,expiresAtMs:expiry};
 const common={exchange:"NSE",tradingsymbol:"FIXTURE",instrument_token:42,transaction_type:"BUY",product:"CNC"};
 const order={...common,order_id:"order1",exchange_order_id:"exchange1",quantity:2,filled_quantity:2,status:"COMPLETE"};
 const trade={...common,trade_id:"trade1",order_id:"order1",exchange_order_id:"exchange1",quantity:2,average_price:100.25,fill_timestamp:filledAt};
 let reads=0;
 const deps={database,credentials:store,resolveApiKey:async()=>"fixture_api",
 checkCurrentApproval:async()=>rights&&!!await verify(client.auth,owner,"zerodha_kite","capture")&&sql("select count(*) from private.broker_evidence_capture_approvals where id="+uuid(approval)+" and enabled and valid_until>clock_timestamp();")==="1",
 checkCredentialRevision:async(_,revision)=>sql("select revision from private.broker_read_connections where id="+uuid(connection)+" and enabled;")===String(revision),
 transport:async(url,init)=>{
  reads++;assert.equal(init.method,"GET");assert.equal(init.credentials,"omit");assert.equal(init.headers.Authorization,"token fixture_api:"+synthetic);
  const path=new URL(url).pathname;assert.ok(["/user/profile","/orders","/trades"].includes(path));
  return Response.json({status:"success",data:path==="/user/profile"?{user_id:"FIXTURE1",broker:"ZERODHA"}:path==="/orders"?[order]:[trade]});
 }};
 // Lose the actual SQL commit response once, then reconcile the exact
 // historical receipt through the adapter. This is not a mock success row.
 let writes=0,recoveryReads=0;
 const receiptDatabase={...database,async query(statement,parameters){
   if(statement.includes("record_revision_bound_broker_capture")){
     writes++;await database.query(statement,parameters);throw Error("Disposable response lost after committed write");
   }
   recoveryReads++;return database.query(statement,parameters);
 }};
 const result=await capture(scope,{...deps,database:receiptDatabase});
 assert.equal(result.status,"write_reconciled");assert.equal(reads,4);assert.equal(writes,1);assert.equal(recoveryReads,1);
 assert.match(result.storageDigest,/^[a-f0-9]{64}$/);
 assert.equal(sql("select count(*) from private.broker_evidence_captures where id="+uuid(result.captureId)+" and owner_id="+uuid(owner)+" and normalized_evidence->'publicPerformanceAllowed'='false'::jsonb;"),"1");
 assert.equal(sql("select count(*) from private.broker_evidence_captures where id="+uuid(result.captureId)+" and storage_digest=encode(sha256(convert_to(normalized_evidence::text,'UTF8')),'hex');"),"1");
 rights=false;
 sql("update private.broker_evidence_capture_approvals set enabled=false where id="+uuid(approval)+";");
 assert.equal((await capture(scope,deps)).status,"denied");assert.equal(reads,4);
 const {privateBrokerCredentialStatements}=module("private-read-credential-store");
 assert.deepEqual(await database.query(privateBrokerCredentialStatements.read,[owner,connection,"zerodha_kite"]),[]);
 assert.equal(await store.disable(identity),"disabled");assert.equal(sql("select count(*) from private.broker_read_credentials where connection_id="+uuid(connection)+";"),"0");
 assert.equal((await store.read(identity)).status,"denied");material.fill(0);
 assert.ok(!(await client.auth.signOut({scope:"global"})).error);
 assert.equal(await verify(client.auth,owner,"zerodha_kite","capture"),null);
 assert.ok(executor.transactions>=10);
 assert.equal(sql("select (not pg_has_role(current_user,'nivedge_broker_runtime','SET'))::text;"),"true");
 console.log("Actual restricted SQL transactions, loopback Auth/MFA, one-time state, encrypted SQL credential, synthetic read-to-capture, committed-response-loss recovery, storage digest, rights revocation and disconnect verified.");
}finally{
 if(owner){await client.auth.signOut({scope:"global"}).catch(()=>{});const removed=await admin.auth.admin.deleteUser(owner);assert.ok(!removed.error,"Fixture user cleanup failed");}
 rmSync(temp,{recursive:true,force:true});
}
assert.equal(sql("select ((select count(*) from auth.users)=0 and (select count(*) from auth.sessions)=0 and (select count(*) from private.broker_authorization_states)=0 and (select count(*) from private.broker_read_connections)=0 and (select count(*) from private.broker_read_credentials)=0 and (select count(*) from private.broker_evidence_capture_approvals)=0 and (select count(*) from private.broker_evidence_captures)=0)::text;"),"true");
console.log("Broker service synthetic data and sessions removed.");
