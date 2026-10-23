import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
const temp=mkdtempSync(join(tmpdir(),'nivedge-private-refresh-'));let checks=0;
const check=fn=>{fn();checks++;};
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function clock(){let now=0,id=0;const timers=new Map();return{set(fn,delay){const key=++id;timers.set(key,{at:now+delay,fn});return key;},clear(key){timers.delete(key);},size:()=>timers.size,async advance(ms){const end=now+ms;while(true){const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>end)break;now=next[1].at;timers.delete(next[0]);next[1].fn();await flush();}now=end;await flush();}};}
function deferred(){let resolve,reject;const promise=new Promise((ok,no)=>{resolve=ok;reject=no;});return{promise,resolve,reject};}
try{
  const build=spawnSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'src/modules/paper-trading/private-read-refresh.ts','--target','ES2022','--module','commonjs','--strict','--skipLibCheck','--ignoreConfig','--outDir',temp],{encoding:'utf8'});assert.equal(build.status,0,build.stdout+build.stderr);
  const {createPrivateReadRefresh:create}=createRequire(import.meta.url)(join(temp,'private-read-refresh.js'));
  {
    const time=clock(),pending=deferred();let calls=0;const busy=[];const r=create({clock:time,read:async()=>{calls++;return pending.promise;},onError:()=>assert.fail('unexpected failure'),onBusy:value=>busy.push(value)});
    r.setActive(true);await flush();check(()=>assert.equal(calls,1));
    const first=r.refresh(),second=r.refresh();check(()=>assert.equal(first,second));await flush();check(()=>assert.equal(calls,1));
    pending.resolve('ok');await first;check(()=>assert.deepEqual(busy,[true,false]));
    await time.advance(14999);check(()=>assert.equal(calls,1));await time.advance(1);check(()=>assert.equal(calls,2));
    r.setActive(false);await time.advance(120000);check(()=>assert.equal(calls,2));
    r.setActive(true);await flush();check(()=>assert.equal(calls,3));r.dispose();check(()=>assert.equal(time.size(),0));
  }
  {
    const time=clock();let calls=0,errors=0;const r=create({clock:time,read:async()=>{calls++;throw new Error('network');},onError:()=>errors++,onBusy:()=>{}});
    r.setActive(true);await flush();check(()=>assert.equal(errors,1));
    for(const [delay,expected] of [[15000,2],[30000,3],[60000,4],[120000,5],[120000,6]]){await time.advance(delay-1);check(()=>assert.equal(calls,expected-1));await time.advance(1);check(()=>assert.equal(calls,expected));}
    r.dispose();await time.advance(500000);check(()=>assert.equal(calls,6));
  }
  {
    const time=clock();let calls=0,errors=0,aborted=0;const r=create({clock:time,read:signal=>{calls++;return new Promise((_,reject)=>signal.addEventListener('abort',()=>{aborted++;reject(new Error('abort'));},{once:true}));},onError:()=>errors++,onBusy:()=>{}});
    r.setActive(true);await flush();await time.advance(9999);check(()=>assert.equal(aborted,0));await time.advance(1);check(()=>assert.equal(aborted,1));check(()=>assert.equal(errors,1));
    await time.advance(15000);check(()=>assert.equal(calls,2));r.setActive(false);await flush();check(()=>assert.equal(aborted,2));check(()=>assert.equal(errors,1));
    r.setActive(true);await flush();check(()=>assert.equal(calls,3));r.dispose();await flush();check(()=>assert.equal(errors,1));check(()=>assert.equal(time.size(),0));
  }
  {
    const time=clock();let calls=0;const r=create({clock:time,read:async()=>{calls++;return'blocked';},onError:()=>assert.fail('blocked is not transient'),onBusy:()=>{}});
    r.setActive(true);await flush();await time.advance(500000);check(()=>assert.equal(calls,1));r.setActive(false);r.setActive(true);await flush();check(()=>assert.equal(calls,1));await r.refresh();check(()=>assert.equal(calls,2));r.dispose();
  }
  {
    const time=clock();let calls=0;const r=create({clock:time,read:async()=>{calls++;return'ok';},onError:()=>assert.fail('disposed error'),onBusy:()=>{}});
    r.setActive(true);r.dispose();await flush();check(()=>assert.equal(calls,0));check(()=>assert.equal(time.size(),0));r.dispose();r.setActive(true);await r.refresh();check(()=>assert.equal(calls,0));
  }
  {
    const time=clock();let active=0,max=0,calls=0;const r=create({clock:time,read:signal=>{calls++;active++;max=Math.max(max,active);return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new Error('abort')),{once:true})).finally(()=>active--);},onError:()=>{},onBusy:()=>{}});
    r.setActive(true);await flush();r.setActive(false);r.setActive(true);await flush();await time.advance(0);check(()=>assert.equal(calls,2));check(()=>assert.equal(max,1));r.dispose();await flush();check(()=>assert.equal(active,0));
  }
  {
    const time=clock(),pending=deferred();let errors=0,calls=0;const r=create({clock:time,read:async()=>{calls++;return pending.promise;},onError:()=>errors++,onBusy:()=>{}});
    r.setActive(true);await flush();await time.advance(10000);pending.resolve('ok');await flush();check(()=>assert.equal(errors,1));await time.advance(14999);check(()=>assert.equal(calls,1));await time.advance(1);check(()=>assert.equal(calls,2));r.dispose();
  }
  console.log(`Private read refresh: ${checks} timing, single-flight, backoff, timeout, pause/resume, blocked-access and disposal assertions passed.`);
}finally{rmSync(temp,{recursive:true,force:true});}
