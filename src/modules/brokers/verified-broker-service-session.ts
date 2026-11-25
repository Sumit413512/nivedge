import { evaluateStepUp } from "../identity/step-up-policy";
import { validBrokerProvider } from "./authorization-state";
import type { BrokerProviderCode } from "./provider-policy";

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
type SessionOperation="connect"|"disconnect"|"capture";
type User={id:string;is_anonymous?:boolean;app_metadata:Record<string,unknown>};
export interface BrokerSessionAuth {
  // Both functions must refer to the same request-scoped Supabase client.
  getUser():Promise<{data:{user:User|null};error:unknown}>;
  getClaims():Promise<{data:{claims:unknown}|null;error:unknown}>;
}
export interface VerifiedBrokerSession{
  readonly userId:string;
  readonly sessionId:string;
  readonly providerCode:BrokerProviderCode;
  readonly operation:SessionOperation;
  readonly authenticatedAt:number;
  readonly expiresAt:number;
}
const object=(v:unknown):Record<string,unknown>|null=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;

/** Unmounted trusted service boundary. Never trust a browser-provided user id,
 * raw decoded JWT, getSession(), or a claimed authorization result.
 * Callers must still bind this identity to a live DB session and current
 * connection/provider entitlements atomically at the sensitive operation.
 */
export async function verifyBrokerServiceSession(auth:BrokerSessionAuth,expectedOwner:string,provider:BrokerProviderCode,operation:SessionOperation,now=Date.now):Promise<VerifiedBrokerSession|null>{
  if(typeof expectedOwner!=="string"||!uuid.test(expectedOwner)||!validBrokerProvider(provider)||
    !["connect","disconnect","capture"].includes(operation))return null;
  try{
    const initial=now();
    if(!Number.isSafeInteger(initial)||initial<0)return null;
    const user=await auth.getUser();
    if(user.error||!user.data.user||user.data.user.id!==expectedOwner||user.data.user.is_anonymous===true||
      user.data.user.app_metadata.nivedge_development!==true)return null;
    const verified=await auth.getClaims(),claims=object(verified.data?.claims);
    if(verified.error||!claims||claims.sub!==expectedOwner||claims.aal!=="aal2"||claims.is_anonymous===true||
      typeof claims.session_id!=="string"||!uuid.test(claims.session_id)||
      object(claims.app_metadata)?.nivedge_development!==true||
      !Number.isSafeInteger(claims.exp)||!Array.isArray(claims.amr))return null;
    if(claims.amr.length>32)return null;
    const methods:{method:string;timestamp:number}[]=[];
    for(const entry of claims.amr){
      const m=object(entry);
      if(!m||typeof m.method!=="string"||typeof m.timestamp!=="number"||!Number.isSafeInteger(m.timestamp)||m.timestamp<0)return null;
      methods.push({method:m.method,timestamp:m.timestamp});
    }
    const end=now();
    if(!Number.isSafeInteger(end)||end<initial||Number(claims.exp)<=Math.floor(end/1000))return null;
    const step=evaluateStepUp({userId:expectedOwner,assuranceLevel:"aal2",authenticationMethods:methods,appMetadata:user.data.user.app_metadata},operation==="disconnect"?"broker.disconnect":"broker.connect",Math.floor(end/1000));
    const latest=methods.find(m=>m.method==="totp"&&m.timestamp===Math.max(-1,...methods.map(x=>x.timestamp)));
    if(!latest)return null;
    if(!step.satisfied)return null;
    // Short service context lifetime, bounded by token and fresh MFA expiry.
    const expiresAt=Math.min(end+30_000,Number(claims.exp)*1000,(latest.timestamp+600)*1000);
    if(!Number.isSafeInteger(expiresAt)||expiresAt<=end)return null;
    return Object.freeze({userId:expectedOwner,sessionId:claims.session_id,providerCode:provider,operation,authenticatedAt:latest.timestamp,expiresAt});
  }catch{return null;}
}
