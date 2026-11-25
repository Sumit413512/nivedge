import { verifyBrokerServiceSession,type BrokerSessionAuth } from "./verified-broker-service-session";
import { privateBrokerStateStatements as state } from "./private-authorization-state-store";
import { privateBrokerCredentialStatements as credential } from "./private-read-credential-store";
import { privateBrokerCaptureStatements as capture } from "./private-kite-capture-store";
import { validBrokerProvider } from "./authorization-state";
import type { BrokerProviderCode } from "./provider-policy";

type Rows=readonly Record<string,unknown>[];
export interface BrokerRuntimeTransaction {
  query(statement:string,parameters:readonly string[]):Promise<Rows>;
}
export interface BrokerRuntimeTransactionExecutor {
  readonly projectRef:string;
  /** One dedicated DB transaction; return only after commit, rollback on error.
   * Never retry callbacks, use a client-facing SQL API, or reuse a connection
   * with unresolved transaction state. The trusted login is not provisioned here.
   */
  transaction<T>(work:(tx:BrokerRuntimeTransaction)=>Promise<T>):Promise<T>;
}
export interface BrokerRuntimeScope {
  readonly ownerId:string;
  readonly providerCode:BrokerProviderCode;
  readonly connectionId?:string;
  readonly approvalId?:string;
  readonly providerAccountId?:string;
}
const projectRef="pnnnujpxugsuiqmcatcz";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
type Operation="connect"|"capture"|"disconnect";
type Plan={operation:Operation;sql:string;args:(sessionId:string)=>readonly string[]};
const denied=()=>new Error("Restricted broker operation denied.");
function bind(scope:BrokerRuntimeScope,statement:string,p:readonly string[]):Plan{
  const matchesConnection=(owner:string,connection:string,provider:string)=>owner===scope.ownerId&&
    connection===scope.connectionId&&typeof scope.connectionId==="string"&&provider===scope.providerCode;
  if((statement===state.issue||statement===state.consume)&&p.length===(statement===state.issue?6:5)&&p[1]===scope.ownerId&&p[3]===scope.providerCode){
    return {operation:"connect",sql:statement===state.issue?
      "select private.runtime_issue_broker_state($1::uuid,$2::text,$3::uuid,$4::text,$5::bigint,$6::bigint) as issued":
      "select * from private.runtime_consume_broker_state($1::uuid,$2::text,$3::uuid,$4::text,$5::bigint)",
      args:sessionId=>{if(p[2]!==sessionId)throw denied();return [sessionId,p[0],p[1],p[3],...p.slice(4)];}};
  }
  if((statement===credential.replace||statement===credential.read||statement===credential.disable)&&
    p.length===(statement===credential.replace?8:3)&&matchesConnection(p[0],p[1],p[2])){
    const sql=statement===credential.replace?"select private.runtime_replace_broker_credential($1::uuid,$2::uuid,$3::uuid,$4::text,$5::bigint,$6::text,$7::text,$8::text,$9::bigint) as status":
      statement===credential.read?"select * from private.runtime_read_broker_credential($1::uuid,$2::uuid,$3::uuid,$4::text)":
      "select private.runtime_disable_broker_connection($1::uuid,$2::uuid,$3::uuid,$4::text) as status";
    return {operation:statement===credential.disable?"disconnect":statement===credential.replace?"connect":"capture",sql,args:sessionId=>[sessionId,...p]};
  }
  if((statement===capture.record||statement===capture.recover)&&p.length===6&&scope.providerCode==="zerodha_kite"&&
    typeof scope.approvalId==="string"&&typeof scope.providerAccountId==="string"&&p[0]===scope.approvalId&&p[3]===scope.providerAccountId&&
    matchesConnection(p[1],p[2],"zerodha_kite")){
    return {operation:"capture",sql:statement===capture.record?
      "select private.runtime_record_broker_capture($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::bigint,$7::jsonb) as receipt":
      "select * from private.runtime_recover_broker_capture($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::bigint,$7::jsonb)",args:sessionId=>[sessionId,...p]};
  }
  throw denied();
}
/** Server-only adapter to the promoted NOLOGIN role. The only SQL paths are
 * exact reviewed statement identities. It independently verifies current
 * request-scoped Auth for each operation and installs minimal signed claims
 * transaction-locally, not raw browser claims. Never mount in an HTTP route
 * until trusted login/secret provisioning and provider approvals are ready.
 */
export function createScopedBrokerRuntimeDatabase(auth:BrokerSessionAuth,input:BrokerRuntimeScope,executor:BrokerRuntimeTransactionExecutor,now=Date.now){
  if(executor.projectRef!==projectRef||typeof input.ownerId!=="string"||!uuid.test(input.ownerId)||!validBrokerProvider(input.providerCode)||
    (input.connectionId!==undefined&&(typeof input.connectionId!=="string"||!uuid.test(input.connectionId)))||
    (input.approvalId!==undefined&&(typeof input.approvalId!=="string"||!uuid.test(input.approvalId)))||
    (input.providerAccountId!==undefined&&(typeof input.providerAccountId!=="string"||!/^[A-Za-z0-9]{1,32}$/.test(input.providerAccountId))))throw denied();
  const scope=Object.freeze({...input});
  return {
    projectRef,
    async query(statement:string,parameters:readonly string[]):Promise<Rows>{
      if(!Array.isArray(parameters)||parameters.length>9||Array.from(parameters).some(v=>typeof v!=="string"||new TextEncoder().encode(v).length>2097152))throw denied();
      const plan=bind(scope,statement,Array.from(parameters));
      let claims:Record<string,unknown>|null=null;
      const identity=await verifyBrokerServiceSession({
        getUser:()=>auth.getUser(),
        getClaims:async()=>{
          const result=await auth.getClaims();
          const c=result.data?.claims;
          if(!result.error&&c&&typeof c==="object"&&!Array.isArray(c)){
            // Copy only claims used by the SQL boundary. No raw token, email,
            // user-editable metadata or unrelated personal information.
            const v=c as Record<string,unknown>;
            claims={sub:v.sub,session_id:v.session_id,aal:v.aal,exp:v.exp,is_anonymous:v.is_anonymous,
              app_metadata:{nivedge_development:(v.app_metadata as Record<string,unknown>|undefined)?.nivedge_development},
              amr:Array.isArray(v.amr)?v.amr.map(m=>({method:m?.method,timestamp:m?.timestamp})):null};
          }
          return result;
        }
      },scope.ownerId,scope.providerCode,plan.operation,now);
      if(!identity||!claims||now()>=identity.expiresAt)throw denied();
      const args=plan.args(identity.sessionId),claimJson=JSON.stringify(claims);
      try{
        return await executor.transaction(async tx=>{
          if(now()>=identity.expiresAt)throw denied();
          await tx.query("set local statement_timeout = '8s'",[]);
          await tx.query("set local lock_timeout = '2s'",[]);
          await tx.query("set local role nivedge_broker_runtime",[]);
          await tx.query("select set_config('request.jwt.claims',$1::text,true) as configured",[claimJson]);
          if(now()>=identity.expiresAt)throw denied();
          const rows=await tx.query(plan.sql,args);
          if(now()>=identity.expiresAt)throw denied();
          return rows;
        });
      }catch{throw new Error("Restricted broker transaction outcome unconfirmed.");}
    }
  };
}
