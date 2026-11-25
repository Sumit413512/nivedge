import { readPrivateKiteEvidence, type PrivateKiteReadScope, type PrivateKiteReadResult } from "./kite-private-read-evidence";
import { persistPrivateKiteCapture, type PrivateCaptureDatabase, type CaptureResult } from "./private-kite-capture-store";
import type { createPrivateReadCredentialStore } from "./private-read-credential-store";

type CredentialReader=Pick<ReturnType<typeof createPrivateReadCredentialStore>,"read">;
type Result=CaptureResult|{status:Exclude<PrivateKiteReadResult["status"],"ready">|"credential_unavailable"};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

/** Unmounted development-only orchestration. Trusted caller must bind the
 * account, session, rights and database. No default transport or secrets,
 * no browser response containing orders, no automatic retries, no execution.
 */
export async function capturePrivateKiteEvidence(input:PrivateKiteReadScope,deps:{
  database:PrivateCaptureDatabase;
  credentials:CredentialReader;
  resolveApiKey:()=>Promise<string|null>;
  checkCurrentApproval:(scope:PrivateKiteReadScope)=>Promise<boolean>;
  checkCredentialRevision:(scope:PrivateKiteReadScope,revision:number)=>Promise<boolean>;
  transport:typeof fetch;
  now?:()=>number;
}):Promise<Result>{
  const scope=Object.freeze({ownerId:input.ownerId,connectionId:input.connectionId,approvalId:input.approvalId,
    providerAccountId:input.providerAccountId,sourceReference:input.sourceReference,tradingDate:input.tradingDate,expiresAtMs:input.expiresAtMs});
  const now=deps.now??Date.now;
  let last=-1;
  function active(){
    const t=now();
    if(!Number.isSafeInteger(t)||t<0||t<last||t>=scope.expiresAtMs||t>8_640_000_000_000_000-19_800_000)return false;
    last=t;
    return new Date(t+19_800_000).toISOString().slice(0,10)===scope.tradingDate;
  }
  if(deps.database.projectRef!=="pnnnujpxugsuiqmcatcz"||![scope.ownerId,scope.connectionId,scope.approvalId].every(x=>typeof x==="string"&&uuid.test(x))||
    typeof scope.providerAccountId!=="string"||!/^[A-Za-z0-9]{1,32}$/.test(scope.providerAccountId)||
    typeof scope.sourceReference!=="string"||!/^[A-Za-z0-9._-]{1,80}$/.test(scope.sourceReference)||
    typeof scope.tradingDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(scope.tradingDate)||!Number.isSafeInteger(scope.expiresAtMs)||!active())return {status:"denied"};
  async function approved(revision?:number){
    try{
      if(!active()||await deps.checkCurrentApproval({...scope})!==true)return false;
      if(revision!==undefined&&await deps.checkCredentialRevision({...scope},revision)!==true)return false;
      return active();
    }catch{return false;}
  }
  if(!await approved())return {status:"denied"};
  try{
    const resolved=await deps.credentials.read({userId:scope.ownerId,connectionId:scope.connectionId,providerCode:"zerodha_kite"});
    if(resolved.status==="denied")return {status:"denied"};
    if(resolved.status!=="ready"||!Number.isSafeInteger(resolved.revision)||resolved.revision<1||
      typeof resolved.credential!=="string"||!/^[A-Za-z0-9_-]{1,256}$/.test(resolved.credential))return {status:"credential_unavailable"};
    const revision=resolved.revision;
    if(!await approved(revision))return {status:"denied"};
    const apiKey=await deps.resolveApiKey();
    if(typeof apiKey!=="string"||!/^[A-Za-z0-9_-]{1,256}$/.test(apiKey))return {status:"credential_unavailable"};
    const evidence=await readPrivateKiteEvidence(scope,{apiKey,accessToken:resolved.credential},()=>approved(revision),deps.transport,now);
    if(evidence.status!=="ready")return {status:evidence.status};
    if(!await approved(revision))return {status:"denied"};
    // The future promoted SQL must atomically bind this same credential revision
    // and current account/rights. Until that is implemented this is fixture-only.
    return await persistPrivateKiteCapture(deps.database,scope,evidence.evidence,now);
  }catch{return {status:"unavailable"};}
}
