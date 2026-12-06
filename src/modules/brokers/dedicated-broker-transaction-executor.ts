import type { BrokerRuntimeTransaction, BrokerRuntimeTransactionExecutor } from "./scoped-broker-runtime-database";

type Rows=readonly Record<string,unknown>[];
/** Driver bridge: connect only to the dedicated development database using a
 * separate least-privilege login and verified TLS. The factory is trusted and
 * must not use a browser API, admin/service_role credentials, or a shared
 * another product's connection. No connection string or credential is exposed here.
 * close() must destroy the physical connection, not return it to a pool.
 */
export interface DedicatedBrokerConnection{
  query(sql:string,parameters:readonly string[]):Promise<Rows>;
  close():Promise<void>;
}
export interface DedicatedBrokerConnectionFactory{
  readonly projectRef:string;
  readonly environment:"development";
  open():Promise<DedicatedBrokerConnection>;
}
const projectRef="pnnnujpxugsuiqmcatcz";
const failure=()=>new Error("Dedicated broker transaction unavailable or unconfirmed.");
const boundary=new Set(["begin","commit","rollback","reset role","discard all"]);
/** Single-use transaction lifecycle, bounded admission, no retry and no pooling
 * of possibly contaminated sessions. This is a server-driver contract, not
 * an activated hosted connection. Never send queries from user text.
 */
export function createDedicatedBrokerTransactionExecutor(factory:DedicatedBrokerConnectionFactory,options:{maxConcurrent?:number;deadlineMs?:number}={}):BrokerRuntimeTransactionExecutor{
  const max=options.maxConcurrent??2,deadline=options.deadlineMs??12000;
  if(factory.projectRef!==projectRef||factory.environment!=="development"||!Number.isSafeInteger(max)||max<1||max>4||
    !Number.isSafeInteger(deadline)||deadline<1000||deadline>30000)throw failure();
  let active=0;
  return {projectRef,async transaction<T>(work:(tx:BrokerRuntimeTransaction)=>Promise<T>):Promise<T>{
    if(active>=max)throw failure();
    active++;
    let connection:DedicatedBrokerConnection|undefined,started=false,committed=false,expired=false,finished=false,inFlight=false,released=false;
    let timer:ReturnType<typeof setTimeout>|undefined,opening:Promise<DedicatedBrokerConnection>|undefined,closing:Promise<void>|undefined;
    const end=Date.now()+deadline;
    const check=()=>{if(expired||finished||Date.now()>=end)throw failure();};
    const release=()=>{if(!released){released=true;active--;}};
    function destroy(c:DedicatedBrokerConnection){
      // Failed destruction leaves the admission slot occupied: never admit
      // unbounded connections while the driver cannot confirm disposal.
      closing??=Promise.resolve().then(()=>c.close()).then(release,()=>{});
      return closing;
    }
    async function execute():Promise<T>{
      opening=Promise.resolve().then(()=>factory.open());
      const opened=await opening;
      connection=opened;
      check();
      await opened.query("begin",[]);started=true;check();
      const tx:BrokerRuntimeTransaction={async query(sql,params){
        check();
        if(inFlight||typeof sql!=="string"||boundary.has(sql.trim().toLowerCase())||!Array.isArray(params))throw failure();
        inFlight=true;
        try{const rows=await opened.query(sql,[...params]);check();return rows;}
        finally{inFlight=false;}
      }};
      const result=await work(tx);check();
      if(inFlight)throw failure();
      await opened.query("commit",[]);committed=true;check();
      return result;
    }
    async function boundedWait(promise:Promise<unknown>){
      let timeout:ReturnType<typeof setTimeout>|undefined;
      try{await Promise.race([promise,new Promise<void>(resolve=>{timeout=setTimeout(resolve,1000);})]);}
      catch{}finally{if(timeout!==undefined)clearTimeout(timeout);}
    }
    try{
      const limit=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(failure());},deadline);});
      return await Promise.race([execute(),limit]);
    }catch{throw failure();}
    finally{
      finished=true;if(timer!==undefined)clearTimeout(timer);
      if(connection){
        const c=connection;
        if(started&&!committed&&!expired&&!inFlight)await boundedWait(Promise.resolve().then(()=>c.query("rollback",[])));
        await boundedWait(destroy(c));
      }else if(opening){
        // Keep the slot until late acquisition has been closed (or rejected).
        // The caller receives the timeout without queuing more connections.
        void opening.then(destroy,release);
      }else release();
    }
  }};
}
