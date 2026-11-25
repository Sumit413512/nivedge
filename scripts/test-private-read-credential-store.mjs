import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const temp=mkdtempSync(join(tmpdir(),"nivedge-read-credential-store-"));
try{
 const compilation=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/brokers/private-read-credential-store.ts","src/modules/brokers/read-credential-key-resolver.ts","--target","ES2022","--module","commonjs","--rootDir","src","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000,windowsHide:true});
 if(compilation.error)throw compilation.error;
 assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
 const require=createRequire(import.meta.url);
 const {createPrivateReadCredentialStore:create}=require(join(temp,"modules/brokers/private-read-credential-store.js"));
 const {createBrokerReadKeyResolver:createKeyResolver}=require(join(temp,"modules/brokers/read-credential-key-resolver.js"));
 const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const t=1800000000000,scope={userId:id(1),connectionId:id(2),providerCode:"zerodha_kite",keyVersion:"fixture-v1",expiresAtMs:t+60000};
 const identity={userId:scope.userId,connectionId:scope.connectionId,providerCode:scope.providerCode};
 const token="disposable-fixture-not-a-broker-token";
 const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 const wrongKey=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 let saved=null,calls=0,revision=1,enabled=true,approved=true;
 const db={projectRef:"pnnnujpxugsuiqmcatcz",async query(sql,params){
   calls++;assert.deepEqual(params.slice(0,3),[identity.userId,identity.connectionId,identity.providerCode]);
   assert.ok(!JSON.stringify(params).includes(token));
   if(sql.includes("replace_broker_read_credential")){
     if(!enabled)return [{status:"denied"}];
     if(Number(params[3])!==revision)return [{status:"conflict"}];
     revision++;
     saved={keyVersion:params[4],nonceHex:params[5],ciphertextHex:params[6],expiresAtMs:params[7],revision:String(revision)};
     return [{status:"stored"}];
   }
   if(sql.includes("disable_broker_read_connection")){
     if(!enabled)return [{status:"already_disabled"}];
     enabled=false;saved=null;return [{status:"disabled"}];
   }
   return saved&&enabled?[{...saved}]:[];
 }};
 const resolver=async(v,usage)=>{assert.equal(v,"fixture-v1");assert.ok(["encrypt","decrypt"].includes(usage));return key;};
 const authorize=async(s)=>{assert.deepEqual(s,identity);return approved;};
 const store=create(db,resolver,authorize,()=>t);
 assert.equal(await store.replace(scope,1,token),"stored");
 assert.equal(revision,2);assert.ok(saved&&!JSON.stringify(saved).includes(token));
 assert.deepEqual(await store.read(identity),{status:"ready",credential:token,revision:2});
 assert.equal(await store.replace(scope,1,token),"conflict");
 assert.deepEqual(await create(db,async()=>wrongKey,authorize,()=>t).read(identity),{status:"unavailable"});
 assert.deepEqual(await create(db,resolver,authorize,()=>t+60000).read(identity),{status:"denied"});
 const count=calls;approved=false;
 assert.deepEqual(await store.read(identity),{status:"denied"});
 assert.equal(await store.replace(scope,2,token),"denied");assert.equal(calls,count);approved=true;
 let reads=0;
 const rotated={...db,async query(){return ++reads===1?[{...saved}]:[{...saved,revision:"3"}];}};
 assert.deepEqual(await create(rotated,resolver,authorize,()=>t).read(identity),{status:"denied"});
 assert.equal(reads,2);
 let checks=0;
 const revoked=create(db,resolver,async()=>++checks<3,()=>t);
 assert.deepEqual(await revoked.read(identity),{status:"denied"});
 let writes=0;
 const uncertain=create({...db,query:async()=>{writes++;throw Error("fixture lost receipt");}},resolver,authorize,()=>t);
 assert.equal(await uncertain.replace(scope,2,token),"write_unconfirmed");assert.equal(writes,1);
 // Revoked read entitlement must not trap the owner in a local connection.
 const operations=[];
 const disconnectOnly=create(db,resolver,async(s,op)=>{assert.deepEqual(s,identity);operations.push(op);return op==="disable";},()=>t);
 assert.deepEqual(await disconnectOnly.read(identity),{status:"denied"});
 assert.equal(await disconnectOnly.replace(scope,2,token),"denied");
 assert.equal(await disconnectOnly.disable(identity),"disabled");assert.equal(saved,null);
 assert.deepEqual(operations,["read","replace","disable"]);
 assert.deepEqual(await store.read(identity),{status:"denied"});
 assert.equal(await store.disable(identity),"already_disabled");
 assert.equal(await store.replace(scope,2,token),"denied");
 assert.throws(()=>create({...db,projectRef:"not-nivedge"},resolver,authorize),/Dedicated/);
 // Only synthetic in-memory key material; a deployment loader is not configured.
 let policy={activeVersion:"fixture-v2",decryptVersions:["fixture-v1"]},loads=0,lastMaterial;
 const load=async(v)=>{loads++;lastMaterial=new Uint8Array(32).fill(v==="fixture-v1"?11:22);return lastMaterial;};
 const keyResolver=createKeyResolver(async()=>policy,load);
 assert.equal(await keyResolver("fixture-v1","encrypt"),null);assert.equal(loads,0);
 const decryption=await keyResolver("fixture-v1","decrypt");
 assert.ok(decryption&&!decryption.extractable&&decryption.usages.length===1&&decryption.usages[0]==="decrypt");
 assert.ok(lastMaterial.every(x=>x===0));
 const encryption=await keyResolver("fixture-v2","encrypt");
 assert.ok(encryption&&!encryption.extractable&&encryption.usages[0]==="encrypt");assert.ok(lastMaterial.every(x=>x===0));
 const iv=new Uint8Array(12),encoded=new TextEncoder().encode("synthetic");
 const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},encryption,encoded);
 assert.equal(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv},await keyResolver("fixture-v2","decrypt"),cipher)),"synthetic");
 assert.equal(await keyResolver("unknown","decrypt"),null);
 const revokedResolver=createKeyResolver(async()=>policy,async v=>{const buffer=await load(v);policy={activeVersion:"fixture-v3",decryptVersions:[]};return buffer;});
 assert.equal(await revokedResolver("fixture-v2","decrypt"),null);assert.ok(lastMaterial.every(x=>x===0));
 const invalidMaterial=new Uint8Array(31).fill(3);
 assert.equal(await createKeyResolver(async()=>policy,async()=>invalidMaterial)("fixture-v3","encrypt"),null);
 assert.ok(invalidMaterial.every(x=>x===0));
 assert.equal(await createKeyResolver(async()=>({...policy,decryptVersions:["duplicate","duplicate"]}),load)("fixture-v3","encrypt"),null);
 console.log("Versioned broker key resolver: active-only encryption, explicitly retired decrypt keys, revocation, nonextractable import and buffer clearing passed.");
 console.log("Private encrypted credential lifecycle fixtures passed: no plaintext persistence, revision, rotation, expiry, rights, local disable, uncertain receipt.");
}finally{rmSync(temp,{recursive:true,force:true});}
