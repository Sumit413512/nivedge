import { normalizeKiteEquityEvidence, type KiteEvidenceScope } from "./kite-evidence-normalizer";
import type { PrivateKiteReadScope } from "./kite-private-read-evidence";

type Evidence = Awaited<ReturnType<typeof normalizeKiteEquityEvidence>>;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const digest=/^[a-f0-9]{64}$/;
const record=(v:unknown):Record<string,unknown>=>{
  if(!v||typeof v!=="object"||Array.isArray(v))throw new TypeError("Invalid capture object.");
  return v as Record<string,unknown>;
};
function exact(v:unknown,keys:readonly string[]){
  const r=record(v);
  if(Object.keys(r).length!==keys.length||keys.some(k=>!Object.hasOwn(r,k)))throw new TypeError("Unexpected capture fields.");
  return r;
}
function list(v:unknown):unknown[]{
  if(!Array.isArray(v)||v.length>2000)throw new TypeError("Invalid capture rows.");
  return Array.from(v);
}
function same(a:unknown,b:unknown):boolean{
  if(a===b)return true;
  if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((v,i)=>same(v,b[i]));
  if(a&&b&&typeof a==="object"&&typeof b==="object"&&!Array.isArray(a)&&!Array.isArray(b)){
    const ar=record(a),br=record(b),keys=Object.keys(ar);
    return keys.length===Object.keys(br).length&&keys.every(k=>Object.hasOwn(br,k)&&same(ar[k],br[k]));
  }
  return false;
}
const states={complete:"COMPLETE",cancelled:"CANCELLED",rejected:"REJECTED",open:"OPEN",other:"OTHER"} as const;
function common(r:Record<string,unknown>){
  if(r.side!=="buy"&&r.side!=="sell")throw new TypeError("Invalid side.");
  return {exchange:r.market,tradingsymbol:r.symbol,instrument_token:r.instrumentToken,transaction_type:r.side==="buy"?"BUY":"SELL",product:r.product};
}
/** Reconstruct and normalize all rows independently before crossing the storage boundary.
 * Reject ambient fields, changed digests, fabricated reconciliation and duplicate normalized rows.
 * A digest is integrity evidence, not proof of source authenticity or provider completeness.
 */
export async function verifyNormalizedKiteCapture(input:unknown,scope:PrivateKiteReadScope):Promise<Evidence>{
  const e=exact(input,["methodologyVersion","provider","scope","digest","orders","trades","reconciliation","duplicateOrderRows","duplicateTradeRows","coverage","sourceCoverage","publicPerformanceAllowed"]);
  const s=exact(e.scope,["ownerId","connectionId","tradingDate","sourceReference","capturedAt"]);
  if(s.ownerId!==scope.ownerId||s.connectionId!==scope.connectionId||s.tradingDate!==scope.tradingDate||s.sourceReference!==scope.sourceReference||
    typeof s.capturedAt!=="string"||typeof e.digest!=="string"||!digest.test(e.digest))throw new TypeError("Capture scope mismatch.");
  const orders=list(e.orders).map(v=>{
    const r=exact(v,["orderId","exchangeOrderId","market","symbol","instrumentToken","side","product","quantity","reportedFilledQuantity","status"]);
    if(typeof r.status!=="string"||!Object.hasOwn(states,r.status))throw new TypeError("Invalid normalized status.");
    return {order_id:r.orderId,exchange_order_id:r.exchangeOrderId,...common(r),quantity:r.quantity,filled_quantity:r.reportedFilledQuantity,status:states[r.status as keyof typeof states]};
  });
  const trades=list(e.trades).map(v=>{
    const r=exact(v,["tradeId","orderId","exchangeOrderId","market","symbol","instrumentToken","side","product","quantity","fillPricePaise","filledAt"]);
    if(typeof r.fillPricePaise!=="number"||!Number.isSafeInteger(r.fillPricePaise)||typeof r.filledAt!=="string")throw new TypeError("Invalid normalized fill.");
    const t=Date.parse(r.filledAt);
    if(!Number.isFinite(t)||new Date(t).toISOString()!==r.filledAt||t%1000!==0)throw new TypeError("Invalid normalized timestamp.");
    return {trade_id:r.tradeId,order_id:r.orderId,exchange_order_id:r.exchangeOrderId,...common(r),quantity:r.quantity,
      average_price:r.fillPricePaise/100,fill_timestamp:new Date(t+19_800_000).toISOString().slice(0,19).replace("T"," ")};
  });
  const reconstructed=await normalizeKiteEquityEvidence({ownerId:scope.ownerId,connectionId:scope.connectionId,sourceReference:scope.sourceReference,tradingDate:scope.tradingDate,capturedAt:s.capturedAt} satisfies KiteEvidenceScope,{status:"success",data:orders},{status:"success",data:trades});
  const count=(v:unknown,n:number)=>{
    if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0||v+n>2000)throw new TypeError("Invalid duplicate count.");
    return v;
  };
  const verified={...reconstructed,duplicateOrderRows:count(e.duplicateOrderRows,orders.length),duplicateTradeRows:count(e.duplicateTradeRows,trades.length)};
  if(!same(e,verified))throw new TypeError("Normalized evidence integrity mismatch.");
  return verified;
}

export interface PrivateCaptureDatabase {
 readonly projectRef:string;
 query(statement:string,parameters:readonly string[]):Promise<readonly Record<string,unknown>[]>;
}
export type CaptureResult =
 | {status:"recorded"|"already_recorded"|"write_reconciled";captureId:string;storageDigest:string}
 | {status:"denied"|"invalid_evidence"|"capture_conflict"|"write_unconfirmed"};
const guardedPersist="select private.record_revision_bound_broker_capture($1::uuid,$2::uuid,$3::uuid,$4::text,$5::bigint,$6::jsonb) as receipt";

// The trusted internal SQL adapter may use this read-only query. A future
// least-privilege runtime must expose an equivalent scoped private function,
// not grant broad SELECT on evidence/credential tables. No secret is selected.
const recoverReceipt=`
select c.id::text as "captureId",c.storage_digest as "storageDigest"
from private.broker_evidence_captures c
join private.broker_evidence_capture_approvals a on a.id=c.approval_id
join private.broker_read_connections b on b.id=c.connection_id
join private.broker_read_credentials k on k.connection_id=b.id
join auth.users u on u.id=c.owner_id
where c.approval_id=$1::uuid and c.owner_id=$2::uuid and c.connection_id=$3::uuid
  and a.owner_id=c.owner_id and a.connection_id=c.connection_id and a.provider_account_id=$4::text
  and a.provider_code='zerodha_kite' and a.enabled and a.valid_until>clock_timestamp()
  and b.owner_id=c.owner_id and b.provider_code='zerodha_kite' and b.provider_account_id=$4::text
  and b.revision=$5::bigint and b.enabled and b.revoked_at is null
  and k.owner_id=b.owner_id and k.provider_code=b.provider_code
  and k.expires_at_ms>floor(extract(epoch from clock_timestamp())*1000)
  and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
  and (u.banned_until is null or u.banned_until<=clock_timestamp())
  and c.source_reference=$6::jsonb#>>'{scope,sourceReference}'
  and c.normalized_evidence=$6::jsonb
  and c.storage_digest=encode(sha256(convert_to($6::jsonb::text,'UTF8')),'hex')
`;
export const privateBrokerCaptureStatements=Object.freeze({record:guardedPersist,recover:recoverReceipt});

/** Unmounted adapter to promoted private SQL. Every write requires the current
 * credential revision. At most one read-only exact historical receipt recovery
 * after an ambiguous write; never retry the mutation or infer rollback. */
export async function persistPrivateKiteCapture(database:PrivateCaptureDatabase,inputScope:PrivateKiteReadScope,input:unknown,now:()=>number,expectedRevision:number):Promise<CaptureResult>{
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<1)return {status:"denied"};
  if(database.projectRef!=="pnnnujpxugsuiqmcatcz")return {status:"denied"};
  const scope={ownerId:inputScope.ownerId,connectionId:inputScope.connectionId,approvalId:inputScope.approvalId,providerAccountId:inputScope.providerAccountId,
    sourceReference:inputScope.sourceReference,tradingDate:inputScope.tradingDate,expiresAtMs:inputScope.expiresAtMs};
  const active=()=>{const t=now();return Number.isSafeInteger(t)&&t>=0&&t<=8_640_000_000_000_000-19_800_000&&Number.isSafeInteger(scope.expiresAtMs)&&t<scope.expiresAtMs&&new Date(t+19_800_000).toISOString().slice(0,10)===scope.tradingDate;};
  if(![scope.ownerId,scope.connectionId,scope.approvalId].every(v=>typeof v==="string"&&uuid.test(v))||
    typeof scope.providerAccountId!=="string"||!/^[A-Za-z0-9]{1,32}$/.test(scope.providerAccountId)||!active())return {status:"denied"};
  let payload:string;
  try{
    const evidence=await verifyNormalizedKiteCapture(input,scope);
    if(Date.parse(evidence.scope.capturedAt)>now())return {status:"invalid_evidence"};
    payload=JSON.stringify(evidence);
    if(new TextEncoder().encode(payload).length>2*1024*1024)return {status:"invalid_evidence"};
  }catch{return {status:"invalid_evidence"};}
  if(!active())return {status:"denied"};
  const args=[scope.approvalId,scope.ownerId,scope.connectionId,scope.providerAccountId,String(expectedRevision),payload];
  try{
    const rows=await database.query(guardedPersist,[...args]);
    if(!Array.isArray(rows)||rows.length!==1)throw new Error("Unconfirmed capture receipt.");
    const r=record(rows[0]?.receipt);
    if((r.status==="denied"||r.status==="capture_conflict")&&Object.keys(r).length===1)return {status:r.status};
    if((r.status==="recorded"||r.status==="already_recorded")&&Object.keys(r).length===3&&typeof r.captureId==="string"&&uuid.test(r.captureId)&&typeof r.storageDigest==="string"&&digest.test(r.storageDigest))
      return {status:r.status,captureId:r.captureId,storageDigest:r.storageDigest};
  }catch{/* The transaction may already have committed. */}
  // Authorization or date can change while the write is in flight. Recovery is
  // not a fresh permission to capture, and absence is not proof of rollback.
  try{
    if(active()){
      const rows=await database.query(recoverReceipt,[...args]);
      const r=rows?.[0];
      if(Array.isArray(rows)&&rows.length===1&&r&&Object.keys(r).length===2&&
        typeof r.captureId==="string"&&uuid.test(r.captureId)&&typeof r.storageDigest==="string"&&digest.test(r.storageDigest)&&active())
        return {status:"write_reconciled",captureId:r.captureId,storageDigest:r.storageDigest};
    }
  }catch{/* Keep uncertain status. */}
  return {status:"write_unconfirmed"};
}
