import { validBrokerProvider } from "./authorization-state";
import { brokerCredentialEnvelopeVersion,sealBrokerReadCredential,openBrokerReadCredential,type BrokerCredentialScope } from "./read-credential-envelope";
import type { BrokerProviderCode } from "./provider-policy";

export interface PrivateCredentialDatabase {
  readonly projectRef:string;
  query(statement:string,parameters:readonly string[]):Promise<readonly Record<string,unknown>[]>;
}
export type CredentialIdentity={readonly userId:string;readonly connectionId:string;readonly providerCode:BrokerProviderCode};
export type CredentialOperation="replace"|"read"|"disable";
export type KeyResolver=(keyVersion:string,usage:"encrypt"|"decrypt")=>Promise<CryptoKey|null>;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const keyPattern=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const hex=/^[a-f0-9]+$/;
function bind(input:CredentialIdentity):CredentialIdentity{
  if(![input.userId,input.connectionId].every(v=>typeof v==="string"&&uuid.test(v))||!validBrokerProvider(input.providerCode))throw new TypeError("Invalid connection scope.");
  return {userId:input.userId,connectionId:input.connectionId,providerCode:input.providerCode};
}
function int(v:unknown):number{
  if(typeof v==="string"&&/^\d{1,16}$/.test(v))v=Number(v);
  if(typeof v!=="number"||!Number.isSafeInteger(v)||v<1)throw new TypeError("Invalid credential receipt integer.");
  return v;
}
const replaceSql="select private.replace_broker_read_credential($1::uuid,$2::uuid,$3::text,$4::bigint,$5::text,$6::text,$7::text,$8::bigint) as status";
const readSql="select * from private.read_broker_read_credential($1::uuid,$2::uuid,$3::text)";
const disableSql="select private.disable_broker_read_connection($1::uuid,$2::uuid,$3::text) as status";
const params=(s:CredentialIdentity)=>[s.userId,s.connectionId,s.providerCode];
type Status="stored"|"denied"|"conflict"|"disabled"|"already_disabled"|"write_unconfirmed";
type ReadResult={status:"ready";credential:string;revision:number}|{status:"denied"|"unavailable"};

export const privateBrokerCredentialStatements=Object.freeze({replace:replaceSql,read:readSql,disable:disableSql});

/** Isolated development-only adapter for the reviewed private SQL boundary. Caller supplies
 * approved KMS-backed key resolution and current trusted rights checks. Never mount
 * in client routes. No provider OAuth, automatic retries, real keys or tokens here. */
export function createPrivateReadCredentialStore(db:PrivateCredentialDatabase,resolveKey:KeyResolver,authorize:(scope:CredentialIdentity,operation:CredentialOperation)=>Promise<boolean>,now=Date.now){
  if(db.projectRef!=="pnnnujpxugsuiqmcatcz")throw new Error("Dedicated NIVEDGE development required.");
  async function allowed(s:CredentialIdentity,operation:CredentialOperation){
    try{return await authorize({...s},operation)===true;}catch{return false;}
  }
  function active(expiry:number){const t=now();return Number.isSafeInteger(t)&&t>=0&&t<expiry;}
  async function mutate(sql:string,values:string[],valid:readonly Status[]):Promise<Status>{
    try{
      const rows=await db.query(sql,values);
      const status=rows?.[0]?.status;
      if(Array.isArray(rows)&&rows.length===1&&typeof status==="string"&&valid.includes(status as Status)&&Object.keys(rows[0]).length===1)return status as Status;
    }catch{/* No automatic retry after possible commit. */}
    return "write_unconfirmed";
  }
  return {
    async replace(input:BrokerCredentialScope,expectedRevision:number,credential:string):Promise<Status>{
      const s=bind(input);
      const scope={...s,keyVersion:input.keyVersion,expiresAtMs:input.expiresAtMs};
      if(typeof scope.keyVersion!=="string"||!keyPattern.test(scope.keyVersion)||!Number.isSafeInteger(scope.expiresAtMs)||!active(scope.expiresAtMs)||
        !Number.isSafeInteger(expectedRevision)||expectedRevision<1||!await allowed(s,"replace"))return "denied";
      let envelope;
      try{
        const key=await resolveKey(scope.keyVersion,"encrypt");
        if(!key)return "denied";
        envelope=await sealBrokerReadCredential(key,scope,credential,now());
      }catch{return "denied";}
      if(!active(scope.expiresAtMs)||!await allowed(s,"replace"))return "denied";
      return mutate(replaceSql,[...params(s),String(expectedRevision),envelope.keyVersion,envelope.nonceHex,envelope.ciphertextHex,String(scope.expiresAtMs)],["stored","conflict","denied"]);
    },
    async read(input:CredentialIdentity):Promise<ReadResult>{
      const s=bind(input);
      if(!await allowed(s,"read"))return {status:"denied"};
      try{
        const rows=await db.query(readSql,params(s));
        if(!Array.isArray(rows)||rows.length>1)return {status:"unavailable"};
        if(!rows.length)return {status:"denied"};
        const r=rows[0];
        if(Object.keys(r).length!==5||typeof r.keyVersion!=="string"||!keyPattern.test(r.keyVersion)||
          typeof r.nonceHex!=="string"||r.nonceHex.length!==24||!hex.test(r.nonceHex)||
          typeof r.ciphertextHex!=="string"||r.ciphertextHex.length<34||r.ciphertextHex.length>16416||r.ciphertextHex.length%2!==0||!hex.test(r.ciphertextHex))return {status:"unavailable"};
        const expiresAtMs=int(r.expiresAtMs),revision=int(r.revision);
        if(!active(expiresAtMs)||!await allowed(s,"read"))return {status:"denied"};
        const key=await resolveKey(r.keyVersion,"decrypt");
        if(!key)return {status:"unavailable"};
        const credential=await openBrokerReadCredential(key,{...s,keyVersion:r.keyVersion,expiresAtMs},{version:brokerCredentialEnvelopeVersion,keyVersion:r.keyVersion,nonceHex:r.nonceHex,ciphertextHex:r.ciphertextHex},now());
        if(!credential)return {status:"unavailable"};
        if(!active(expiresAtMs)||!await allowed(s,"read"))return {status:"denied"};
        // Confirm exact revision and envelope still current; local disable or rotation
        // between reads must not release stale decrypted credentials.
        const latest=await db.query(readSql,params(s));
        if(!Array.isArray(latest)||latest.length!==1||Object.keys(latest[0]).length!==5||
          !Object.keys(r).every(k=>Object.hasOwn(latest[0],k)&&latest[0][k]===r[k]))return {status:"denied"};
        if(!active(expiresAtMs)||!await allowed(s,"read"))return {status:"denied"};
        return {status:"ready",credential,revision};
      }catch{return {status:"unavailable"};}
    },
    // Separate authorization operation for local disconnect, not a claim of upstream revoke.
    async disable(input:CredentialIdentity):Promise<Status>{
      const s=bind(input);
      if(!await allowed(s,"disable"))return "denied";
      return mutate(disableSql,params(s),["disabled","already_disabled","denied"]);
    }
  };
}
