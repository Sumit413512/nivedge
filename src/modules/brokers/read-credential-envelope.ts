import type { BrokerProviderCode } from "./provider-policy";
import { validBrokerProvider } from "./authorization-state";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hexPattern=/^[0-9a-f]+$/;
const versionPattern=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export const brokerCredentialEnvelopeVersion="broker-read-evidence-aes-gcm-v1";

export interface BrokerCredentialScope {
  readonly userId:string;
  readonly connectionId:string;
  readonly providerCode:BrokerProviderCode;
  readonly keyVersion:string;
  readonly expiresAtMs:number;
}
export interface BrokerCredentialEnvelope {
  readonly version:typeof brokerCredentialEnvelopeVersion;
  readonly keyVersion:string;
  readonly nonceHex:string;
  readonly ciphertextHex:string;
}
function scopeTuple(scope:BrokerCredentialScope):readonly unknown[] {
  if(typeof scope.userId!=="string"||!uuid.test(scope.userId)||typeof scope.connectionId!=="string"||!uuid.test(scope.connectionId)||
    !validBrokerProvider(scope.providerCode)||typeof scope.keyVersion!=="string"||!versionPattern.test(scope.keyVersion)||
    !Number.isSafeInteger(scope.expiresAtMs)||scope.expiresAtMs<=0)throw new TypeError("Invalid broker credential scope.");
  return [brokerCredentialEnvelopeVersion,"read_evidence",scope.userId,scope.connectionId,scope.providerCode,scope.keyVersion,scope.expiresAtMs];
}
function requireKey(key:CryptoKey,usage:"encrypt"|"decrypt"){
  if(key.type!=="secret"||key.extractable||key.algorithm.name!=="AES-GCM"||(key.algorithm as AesKeyAlgorithm).length!==256||!key.usages.includes(usage))
    throw new TypeError("Non-extractable AES-256-GCM key required.");
}
function hex(bytes:Uint8Array):string{return Array.from(bytes).map(v=>v.toString(16).padStart(2,"0")).join("");}
function fromHex(value:string):Uint8Array<ArrayBuffer> {
  const bytes=new Uint8Array(value.length/2);
  for(let i=0;i<bytes.length;i++)bytes[i]=parseInt(value.slice(i*2,i*2+2),16);
  return bytes;
}
function validToken(value:unknown):value is string{return typeof value==="string"&&/^[!-~]{1,8192}$/.test(value);}
function active(scope:BrokerCredentialScope,nowMs:number):boolean{return Number.isSafeInteger(nowMs)&&nowMs>=0&&nowMs<scope.expiresAtMs;}

/** Isolated cryptographic primitive, not a credential store or provider integration.
 * Real broker secrets remain prohibited until the approved key-management and
 * provider-specific authorization/revocation contracts are implemented.
 */
export async function sealBrokerReadCredential(key:CryptoKey,scope:BrokerCredentialScope,token:string,nowMs:number):Promise<BrokerCredentialEnvelope>{
  const tuple=scopeTuple(scope);requireKey(key,"encrypt");
  if(!active(scope,nowMs)||!validToken(token))throw new TypeError("Invalid or expired read credential.");
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode(JSON.stringify(tuple)),tagLength:128},key,new TextEncoder().encode(token));
  return {version:brokerCredentialEnvelopeVersion,keyVersion:scope.keyVersion,nonceHex:hex(iv),ciphertextHex:hex(new Uint8Array(encrypted))};
}

export async function openBrokerReadCredential(key:CryptoKey,scope:BrokerCredentialScope,envelope:BrokerCredentialEnvelope,nowMs:number):Promise<string|null>{
  const tuple=scopeTuple(scope);requireKey(key,"decrypt");
  if(!active(scope,nowMs)||envelope.version!==brokerCredentialEnvelopeVersion||envelope.keyVersion!==scope.keyVersion||
    typeof envelope.nonceHex!=="string"||envelope.nonceHex.length!==24||!hexPattern.test(envelope.nonceHex)||
    typeof envelope.ciphertextHex!=="string"||envelope.ciphertextHex.length<34||envelope.ciphertextHex.length>16416||
    envelope.ciphertextHex.length%2!==0||!hexPattern.test(envelope.ciphertextHex))return null;
  try{
    const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:fromHex(envelope.nonceHex),additionalData:new TextEncoder().encode(JSON.stringify(tuple)),tagLength:128},key,fromHex(envelope.ciphertextHex));
    const value=new TextDecoder("utf-8",{fatal:true}).decode(plain);
    return validToken(value)?value:null;
  }catch{return null;}
}
