import { createFixtureExecutionRehearsal, fixtureExecutionId, type FixtureExecutionRecord, type FixtureExecutionStore } from "./fixture-execution-rehearsal";

type Rehearsal=ReturnType<typeof createFixtureExecutionRehearsal>;
export interface DurableFixtureExecutionStore{
  read(owner:string,id:string):Promise<FixtureExecutionRecord|null>;
  compareAndSwap(expectedRevision:number,next:FixtureExecutionRecord):Promise<boolean>;
}
/** Async service for a durable fixture-only store. All state transitions reuse
 * the existing reviewed synchronous domain rehearsal; only the storage
 * boundary changes. One mutation, no retry, no network or actual order.
 */
export function createDurableFixtureExecutionRehearsal(store:DurableFixtureExecutionStore){
  function validScope(owner:string,id:string){if(!fixtureExecutionId(owner)||!fixtureExecutionId(id))throw new TypeError("Fixture execution scope required.");}
  async function transition(owner:string,id:string,revision:number,run:(service:Rehearsal)=>FixtureExecutionRecord){
    validScope(owner,id);
    if(!Number.isSafeInteger(revision)||revision<0)throw new TypeError("Invalid fixture revision.");
    const prior=await store.read(owner,id);
    if(revision===0?prior!==null:!prior||prior.intent.userId!==owner||prior.intent.id!==id||prior.revision!==revision)throw new Error("Fixture execution unavailable or revision conflict.");
    let result:FixtureExecutionRecord|null=null;
    const local:FixtureExecutionStore={
      read(o,i){return prior&&prior.intent.userId===o&&prior.intent.id===i?structuredClone(prior):null;},
      compareAndSwap(expected,next){
        if(result!==null||expected!==revision||next.intent.userId!==owner||next.intent.id!==id||next.revision!==revision+1)return false;
        result=structuredClone(next);return true;
      }
    };
    const next=run(createFixtureExecutionRehearsal(local));
    if(result===null||next.revision!==revision+1||next.intent.id!==id||next.intent.userId!==owner)throw new Error("Fixture transition not recorded.");
    let applied:boolean;
    try{applied=await store.compareAndSwap(revision,structuredClone(next));}
    catch{throw new Error("Fixture execution write unconfirmed; read current state before recovery.");}
    if(applied!==true)throw new Error("Fixture execution revision conflict.");
    return structuredClone(next);
  }
  return {
    register(...args:Parameters<Rehearsal["register"]>){return transition(args[0].userId,args[0].id,0,s=>s.register(...args));},
    async read(owner:string,id:string){
      validScope(owner,id);const r=await store.read(owner,id);
      return r&&r.intent.userId===owner&&r.intent.id===id?structuredClone(r):null;
    },
    dispatch(...args:Parameters<Rehearsal["dispatch"]>){return transition(args[0],args[1],args[2],s=>s.dispatch(...args));},
    observe(...args:Parameters<Rehearsal["observe"]>){return transition(args[0],args[1],args[2],s=>s.observe(...args));},
    reconcile(...args:Parameters<Rehearsal["reconcile"]>){return transition(args[0],args[1],args[2],s=>s.reconcile(...args));}
  };
}
