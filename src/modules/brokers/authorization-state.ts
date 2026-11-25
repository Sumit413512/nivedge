import type { BrokerProviderCode } from "./provider-policy";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const statePattern=/^[0-9a-f]{64}$/;
export const brokerStateTtlMs=5*60_000;

export interface BrokerAuthorizationScope {
  readonly userId:string;
  readonly sessionId:string;
  readonly providerCode:BrokerProviderCode;
}
export interface BrokerAuthorizationStateRecord extends BrokerAuthorizationScope {
  readonly digest:string;
  readonly issuedAtMs:number;
  readonly expiresAtMs:number;
}
export interface BrokerAuthorizationStateStore {
  /** Insert only if the digest is absent. The raw state must never be persisted. */
  insert(record:BrokerAuthorizationStateRecord):Promise<boolean>;
  /** Atomic conditional delete: exact digest/owner/session/provider, issued <= now < expires. */
  consume(expected:BrokerAuthorizationScope&{readonly digest:string;readonly nowMs:number}):Promise<BrokerAuthorizationStateRecord|null>;
}
export function validBrokerProvider(value:unknown):value is BrokerProviderCode {
  return value==="zerodha_kite"||value==="upstox"||value==="dhanhq_partner";
}
function validId(value:unknown):value is string{return typeof value==="string"&&uuid.test(value);}
function requireScope(input:BrokerAuthorizationScope):BrokerAuthorizationScope {
  if(!validId(input.userId)||!validId(input.sessionId)||!validBrokerProvider(input.providerCode))throw new TypeError("Invalid broker authorization scope.");
  return {userId:input.userId,sessionId:input.sessionId,providerCode:input.providerCode};
}
function validTime(value:number):boolean {
  return Number.isSafeInteger(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER-brokerStateTtlMs;
}
function hex(bytes:Uint8Array):string {
  return Array.from(bytes).map(byte=>byte.toString(16).padStart(2,"0")).join("");
}
async function digest(state:string):Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(state))));
}

/** Unmounted server boundary. Caller must verify a real authenticated session and provider entitlement. */
export async function issueBrokerAuthorizationState(store:BrokerAuthorizationStateStore,input:BrokerAuthorizationScope,nowMs:number):
 Promise<{status:"issued";state:string;expiresAtMs:number}|{status:"unavailable"}> {
  const scope=requireScope(input);
  if(!validTime(nowMs))throw new TypeError("Invalid authorization clock.");
  const state=hex(crypto.getRandomValues(new Uint8Array(32)));
  const record={...scope,digest:await digest(state),issuedAtMs:nowMs,expiresAtMs:nowMs+brokerStateTtlMs};
  try {
    if(await store.insert({...record})!==true)return {status:"unavailable"};
    return {status:"issued",state,expiresAtMs:record.expiresAtMs};
  }catch{return {status:"unavailable"};}
}

export async function consumeBrokerAuthorizationState(store:BrokerAuthorizationStateStore,input:BrokerAuthorizationScope,state:unknown,nowMs:number):
 Promise<{status:"consumed";scope:BrokerAuthorizationScope}|{status:"denied"|"unconfirmed"}> {
  const scope=requireScope(input);
  if(!validTime(nowMs))throw new TypeError("Invalid authorization clock.");
  if(typeof state!=="string"||!statePattern.test(state))return {status:"denied"};
  const hash=await digest(state);
  try{
    const record=await store.consume({...scope,digest:hash,nowMs});
    if(record===null)return {status:"denied"};
    if(record.digest!==hash||record.userId!==scope.userId||record.sessionId!==scope.sessionId||record.providerCode!==scope.providerCode||
      !validTime(record.issuedAtMs)||!Number.isSafeInteger(record.expiresAtMs)||record.expiresAtMs!==record.issuedAtMs+brokerStateTtlMs||
      nowMs<record.issuedAtMs||nowMs>=record.expiresAtMs)return {status:"unconfirmed"};
    return {status:"consumed",scope};
  }catch{return {status:"unconfirmed"};}
}
