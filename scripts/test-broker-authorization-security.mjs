import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";

const temp=mkdtempSync(join(tmpdir(),"nivedge-broker-security-"));
try{
  const compilation=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/brokers/authorization-state.ts","src/modules/brokers/read-credential-envelope.ts","--target","ES2022","--module","commonjs","--rootDir","src","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000,windowsHide:true});
  if(compilation.error)throw compilation.error;
  assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
  const require=createRequire(import.meta.url);
  const {issueBrokerAuthorizationState,consumeBrokerAuthorizationState,brokerStateTtlMs}=require(join(temp,"modules/brokers/authorization-state.js"));
  const {sealBrokerReadCredential,openBrokerReadCredential}=require(join(temp,"modules/brokers/read-credential-envelope.js"));
  const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
  const scope={userId:id(1),sessionId:id(2),providerCode:"zerodha_kite"},now=1_800_000_000_000;
  const records=new Map();
  const store={
    async insert(record){if(records.has(record.digest))return false;records.set(record.digest,record);return true;},
    async consume(q){
      const r=records.get(q.digest);
      if(!r||r.userId!==q.userId||r.sessionId!==q.sessionId||r.providerCode!==q.providerCode||q.nowMs<r.issuedAtMs||q.nowMs>=r.expiresAtMs)return null;
      records.delete(q.digest);return r;
    }
  };
  const issue=await issueBrokerAuthorizationState(store,scope,now);
  assert.equal(issue.status,"issued");assert.match(issue.state,/^[0-9a-f]{64}$/);
  assert.equal(issue.expiresAtMs,now+brokerStateTtlMs);
  const hash=createHash("sha256").update(issue.state).digest("hex");
  assert.ok(records.has(hash));assert.ok(!JSON.stringify([...records]).includes(issue.state));
  for(const wrong of [{userId:id(3)},{sessionId:id(3)},{providerCode:"upstox"}])
    assert.equal((await consumeBrokerAuthorizationState(store,{...scope,...wrong},issue.state,now)).status,"denied");
  assert.equal((await consumeBrokerAuthorizationState(store,scope,issue.state,now-1)).status,"denied");
  assert.equal((await consumeBrokerAuthorizationState(store,scope,"not-a-state",now)).status,"denied");
  const concurrent=await Promise.all(Array.from({length:8},()=>consumeBrokerAuthorizationState(store,scope,issue.state,now+1)));
  assert.equal(concurrent.filter(x=>x.status==="consumed").length,1);
  assert.equal(concurrent.filter(x=>x.status==="denied").length,7);
  const expired=await issueBrokerAuthorizationState(store,scope,now);
  assert.equal((await consumeBrokerAuthorizationState(store,scope,expired.state,expired.expiresAtMs)).status,"denied");
  assert.equal((await issueBrokerAuthorizationState({insert:async()=>false},scope,now)).status,"unavailable");
  assert.equal((await consumeBrokerAuthorizationState({consume:async()=>{throw new Error("private fixture failure");}},scope,expired.state,now)).status,"unconfirmed");
  assert.equal((await consumeBrokerAuthorizationState({consume:async()=>({...records.get(createHash("sha256").update(expired.state).digest("hex")),userId:id(9)})},scope,expired.state,now)).status,"unconfirmed");
  await assert.rejects(issueBrokerAuthorizationState(store,{...scope,providerCode:"invalid"},now),TypeError);
  const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  const wrongKey=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  const credentialScope={userId:scope.userId,connectionId:id(5),providerCode:scope.providerCode,keyVersion:"fixture-v1",expiresAtMs:now+1000};
  const token="fixture-only-not-a-provider-credential";
  const a=await sealBrokerReadCredential(key,credentialScope,token,now);
  const b=await sealBrokerReadCredential(key,credentialScope,token,now);
  assert.notEqual(a.nonceHex,b.nonceHex);assert.notEqual(a.ciphertextHex,b.ciphertextHex);
  assert.ok(!JSON.stringify(a).includes(token));
  assert.equal(await openBrokerReadCredential(key,credentialScope,a,now),token);
  assert.equal(await openBrokerReadCredential(wrongKey,credentialScope,a,now),null);
  for(const change of [{userId:id(6)},{connectionId:id(6)},{providerCode:"upstox"},{keyVersion:"fixture-v2"},{expiresAtMs:now+1001}])
    assert.equal(await openBrokerReadCredential(key,{...credentialScope,...change},a,now),null);
  assert.equal(await openBrokerReadCredential(key,credentialScope,{...a,ciphertextHex:(a.ciphertextHex[0]==="a"?"b":"a")+a.ciphertextHex.slice(1)},now),null);
  assert.equal(await openBrokerReadCredential(key,credentialScope,a,credentialScope.expiresAtMs),null);
  await assert.rejects(sealBrokerReadCredential(key,credentialScope,token,credentialScope.expiresAtMs),TypeError);
  const extractable=await crypto.subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt","decrypt"]);
  await assert.rejects(sealBrokerReadCredential(extractable,credentialScope,token,now),TypeError);
  console.log("Broker state binding, expiry, concurrent replay denial and credential envelope fixture tests passed.");
}finally{rmSync(temp,{recursive:true,force:true});}
