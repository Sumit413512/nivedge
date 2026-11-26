import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const temp=mkdtempSync(join(tmpdir(),"nivedge-private-json-"));
try{
 const c=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/lib/security/private-json.ts","--target","ES2022","--module","commonjs","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000});
 assert.equal(c.status,0,c.stdout+c.stderr);
 const {readPrivateJson:read}=createRequire(import.meta.url)(join(temp,"private-json.js"));
 const req=(body,headers={},signal)=>new Request("https://fixture.example/api",{method:"POST",body,duplex:"half",headers:{"content-type":"application/json",...headers},signal});
 assert.deepEqual(await read(req('{"ok":true}'),32),{ok:true,value:{ok:true}});
 assert.equal((await read(req("{} ",{"content-length":"3"}),32)).ok,true);
 assert.equal((await read(req("{}",{"content-type":"text/plain"}),32)).status,415);
 assert.equal((await read(req("{}",{"content-encoding":"gzip"}),32)).status,415);
 assert.equal((await read(req("{}",{"content-length":"100"}),32)).status,413);
 assert.equal((await read(req("{}",{"content-length":"2,2"}),32)).status,400);
 assert.equal((await read(req("{}",{"content-length":"3"}),32)).status,400);
 assert.equal((await read(req("x".repeat(33)),32)).status,413);
 assert.equal((await read(req("{"),32)).status,400);
 assert.equal((await read(req(new Uint8Array([255])),32)).status,400);
 assert.equal((await read(req(null),32)).status,400);
 let cancelled=false;
 const slow=new ReadableStream({start(controller){controller.enqueue(new Uint8Array([123]));},cancel(){cancelled=true;}});
 assert.equal((await read(req(slow),32,30)).status,408);assert.equal(cancelled,true);
 const abort=new AbortController();const stream=new ReadableStream({start(){}});const pending=read(req(stream,{},abort.signal),32,1000);abort.abort();
 assert.equal((await pending).status,408);
 // Fragmented valid input remains accepted, including occasional empty chunks.
 const fragments=new ReadableStream({start(controller){
   controller.enqueue(new Uint8Array(0));
   for(const byte of new TextEncoder().encode('{"ok":true}'))controller.enqueue(Uint8Array.of(byte));
   controller.close();
 }});
 assert.deepEqual(await read(req(fragments),32),{ok:true,value:{ok:true}});
 let emptyCancelled=false;
 const emptyFlood=new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(0));},cancel(){emptyCancelled=true;}});
 assert.equal((await read(req(emptyFlood),32,1000)).status,400);
 assert.equal(emptyCancelled,true);
 // Cancellation from an uncooperative upstream must not hold the response open.
 const neverCancels=new ReadableStream({start(){},cancel(){return new Promise(()=>{});}});
 assert.equal((await read(req(neverCancels),32,30)).status,408);
 const broken=new ReadableStream({pull(controller){controller.error(new Error("fixture read error"));}});
 assert.equal((await read(req(broken),32)).status,400);
 const alreadyAborted=new AbortController();alreadyAborted.abort();
 assert.equal((await read(req("{}",{},alreadyAborted.signal),32)).status,408);
 await assert.rejects(read(req("{}"),65537),/policy/);
 console.log("Private API reader: size, content encoding, malformed UTF-8/JSON, declared length, timeout and abort controls passed.");
}finally{rmSync(temp,{recursive:true,force:true});}
