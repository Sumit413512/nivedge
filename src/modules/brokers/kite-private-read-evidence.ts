import { normalizeKiteEquityEvidence, type KiteEvidenceScope } from "./kite-evidence-normalizer";

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const token=/^[A-Za-z0-9_-]{1,256}$/;
const account=/^[A-Za-z0-9]{1,32}$/;
const maxBytes=2*1024*1024;
const day=(ms:number)=>new Date(ms+19_800_000).toISOString().slice(0,10);

export interface PrivateKiteReadScope {
  readonly ownerId:string;
  readonly connectionId:string;
  readonly providerAccountId:string;
  readonly approvalId:string;
  readonly sourceReference:string;
  readonly tradingDate:string;
  readonly expiresAtMs:number;
}
export type PrivateKiteReadResult =
  | {status:"ready"; evidence:Awaited<ReturnType<typeof normalizeKiteEquityEvidence>>}
  | {status:"denied"|"reauthorization_required"|"account_mismatch"|"rate_limited"|"unavailable"|"invalid_evidence"};
class ReadFailure extends Error {
  constructor(readonly status:Exclude<PrivateKiteReadResult["status"],"ready">){super("Private evidence read failed.");}
}
async function body(response:Response):Promise<unknown>{
  const reader=response.body?.getReader();
  if(!reader)throw new ReadFailure("unavailable");
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let bytes=0,text="";
  try{
    for(;;){
      const chunk=await reader.read();
      if(chunk.done)return JSON.parse(text+decoder.decode()) as unknown;
      bytes+=chunk.value.byteLength;
      if(bytes>maxBytes)throw new ReadFailure("invalid_evidence");
      text+=decoder.decode(chunk.value,{stream:true});
    }
  }finally{void reader.cancel().catch(()=>undefined);}
}
function profileMatches(value:unknown,id:string):boolean{
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const row=value as Record<string,unknown>;
  if(row.status!=="success"||!row.data||typeof row.data!=="object"||Array.isArray(row.data))return false;
  const data=row.data as Record<string,unknown>;
  return data.user_id===id&&data.broker==="ZERODHA";
}

/** Unmounted server-side transport. No default network capability or credential resolver.
 * Caller must supply an authoritative current rights check and server-only credentials.
 * No order mutations, persistence, retries, rankings or full-history claims.
 */
export async function readPrivateKiteEvidence(
  input:PrivateKiteReadScope,
  credentials:{readonly apiKey:string;readonly accessToken:string},
  checkCurrentApproval:(scope:PrivateKiteReadScope)=>Promise<boolean>,
  transport:typeof fetch,
  now:()=>number=Date.now,
):Promise<PrivateKiteReadResult>{
  const scope:PrivateKiteReadScope=Object.freeze({
    ownerId:input.ownerId,connectionId:input.connectionId,providerAccountId:input.providerAccountId,
    approvalId:input.approvalId,sourceReference:input.sourceReference,tradingDate:input.tradingDate,expiresAtMs:input.expiresAtMs
  });
  const {apiKey,accessToken}=credentials;
  if(![scope.ownerId,scope.connectionId,scope.approvalId].every(v=>typeof v==="string"&&uuid.test(v))||
    typeof scope.providerAccountId!=="string"||!account.test(scope.providerAccountId)||
    typeof scope.sourceReference!=="string"||!/^[A-Za-z0-9._-]{1,80}$/.test(scope.sourceReference)||
    typeof scope.tradingDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(scope.tradingDate)||
    !Number.isSafeInteger(scope.expiresAtMs)||![apiKey,accessToken].every(v=>typeof v==="string"&&token.test(v)))return {status:"denied"};
  let last=-1;
  function clock(){
    const t=now();
    if(!Number.isSafeInteger(t)||t<0||t<last||t>=scope.expiresAtMs||day(t)!==scope.tradingDate)throw new ReadFailure("denied");
    last=t;return t;
  }
  async function authorized(){
    clock();
    if(await checkCurrentApproval({...scope})!==true)throw new ReadFailure("denied");
    clock();
  }
  async function read(path:"/user/profile"|"/orders"|"/trades"){
    await authorized();
    let response:Response;
    try{
      response=await transport("https://api.kite.trade"+path,{method:"GET",redirect:"error",cache:"no-store",credentials:"omit",
        headers:{Authorization:"token "+apiKey+":"+accessToken,"X-Kite-Version":"3",Accept:"application/json"},
        signal:AbortSignal.timeout(8000)});
    }catch{throw new ReadFailure("unavailable");}
    if(!response.ok||response.redirected){
      void response.body?.cancel().catch(()=>undefined);
      throw new ReadFailure(response.status===401||response.status===403?"reauthorization_required":response.status===429?"rate_limited":"unavailable");
    }
    if(!/^application\/json(?:;|$)/i.test(response.headers.get("content-type")??"")){
      void response.body?.cancel().catch(()=>undefined);throw new ReadFailure("invalid_evidence");
    }
    const data=await body(response).catch(error=>{throw error instanceof ReadFailure?error:new ReadFailure("invalid_evidence");});
    clock();return data;
  }
  try{
    if(!profileMatches(await read("/user/profile"),scope.providerAccountId))return {status:"account_mismatch"};
    const orders=await read("/orders"),trades=await read("/trades");
    const capturedAt=new Date(clock()).toISOString();
    if(!profileMatches(await read("/user/profile"),scope.providerAccountId))return {status:"account_mismatch"};
    await authorized();
    const evidenceScope:KiteEvidenceScope={ownerId:scope.ownerId,connectionId:scope.connectionId,sourceReference:scope.sourceReference,
      tradingDate:scope.tradingDate,capturedAt};
    const evidence=await normalizeKiteEquityEvidence(evidenceScope,orders,trades).catch(()=>null);
    if(!evidence)return {status:"invalid_evidence"};
    await authorized();
    return {status:"ready",evidence};
  }catch(error){return {status:error instanceof ReadFailure?error.status:"unavailable"};}
}
