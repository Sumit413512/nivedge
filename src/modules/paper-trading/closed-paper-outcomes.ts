import type { auditClosedPaperResults } from "./closed-paper-audit";
import { iso8601TimestampMs } from "../../domain/validation";

export const paperOutcomeMethodology = "closed-paper-daily-outcomes-v1";
type Audit = Awaited<ReturnType<typeof auditClosedPaperResults>>;

/** Private realized paper outcomes only; no starting capital, equity curve,
 * account return, prediction, risk-adjusted score or broker performance. */
export function projectClosedPaperOutcomes(audit: Audit) {
  if (audit.executionMode!=="paper" || audit.methodologyVersion!=="closed-paper-input-audit-v1" ||
    !/^[a-f0-9]{64}$/.test(audit.inputHash) || !Array.isArray(audit.inputs) ||
    audit.inputs.length!==audit.recordCount || audit.inputs.length>200) throw new TypeError("Invalid paper audit.");
  const sum=(a:number,b:number)=>{const n=a+b;if(!Number.isFinite(n))throw new TypeError("Outcome total overflow.");return n;};
  const seen=new Set<string>();
  const days=new Map<string,{date:string;count:number;gross:number;charges:number;net:number}>();
  let positive=0,negative=0,flat=0,gross=0,charges=0,net=0;
  // Classify the recorded net rounded for INR display, with half-paise ties away from zero.
  // Keep raw recorded amounts for aggregation; do not sum rounded per-trade values.
  for(const row of audit.inputs){
    if(typeof row.requestId!=="string"||!row.requestId||seen.has(row.requestId)||
      ![row.gross,row.charges,row.net].every(Number.isFinite)||row.charges<0)throw new TypeError("Invalid audit record.");
    seen.add(row.requestId);
    const date=new Date(iso8601TimestampMs(row.closedAt,"closedAt")+19_800_000).toISOString().slice(0,10);
    if(row.net>=0.005)positive++;
    else if(row.net<=-0.005)negative++;
    else flat++;
    gross=sum(gross,row.gross);charges=sum(charges,row.charges);net=sum(net,row.net);
    const d=days.get(date)??{date,count:0,gross:0,charges:0,net:0};
    d.count++;d.gross=sum(d.gross,row.gross);d.charges=sum(d.charges,row.charges);d.net=sum(d.net,row.net);
    days.set(date,d);
  }
  const equivalent=(a:number,b:number)=>Number.isFinite(b)&&Math.abs(a-b)<=1e-7+Math.max(Math.abs(a),Math.abs(b))*1e-12;
  if(!equivalent(gross,audit.gross)||!equivalent(charges,audit.charges)||!equivalent(net,audit.net))throw new TypeError("Inconsistent audit totals.");
  let cumulative=0,peak=0,largestDailyDecline=0;
  const daily=[...days.values()].sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0).map(d=>{
    cumulative=sum(cumulative,d.net);
    peak=Math.max(peak,cumulative);
    largestDailyDecline=Math.max(largestDailyDecline,peak-cumulative);
    return {...d,cumulativeNet:cumulative};
  });
  return {methodologyVersion:paperOutcomeMethodology,inputHash:audit.inputHash,recordCount:audit.recordCount,
    positive,negative,flat,gross,charges,net,daily,
    largestDailyDecline:audit.recordCount?largestDailyDecline:null,
    averageNet:audit.recordCount?net/audit.recordCount:null};
}
