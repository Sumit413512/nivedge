import type { PaperPortfolioReadModel, PaperPortfolioClosedTrade } from "./portfolio-read-model";

export const closedPaperAuditVersion = "closed-paper-input-audit-v1";
type ClosedRow = Pick<PaperPortfolioClosedTrade,"requestId"|"positionId"|"opportunityVersionId"|"revision"|"direction"|"quantity"|"entryPrice"|"exitPrice"|"entrySimulatedCharges"|"exitSimulatedCharges"|"closedAt"|"grossRealizedPnl"|"netRealizedPnl">;

function finite(value:number):number {
  if (typeof value!=="number" || !Number.isFinite(value)) throw new TypeError("Non-finite audit value.");
  return value;
}
function equivalent(a:number,b:number):boolean {
  return Math.abs(a-b)<=1e-7+Math.max(Math.abs(a),Math.abs(b))*1e-12;
}

/** Reproduce recorded closed simulated results, never an expert or broker performance score. */
export async function auditClosedPaperResults(portfolio:Pick<PaperPortfolioReadModel,"closedTrades"|"summary">) {
  const rows:readonly ClosedRow[]=portfolio.closedTrades;
  if(rows.length>200 || rows.length!==portfolio.summary.closedTrades) throw new TypeError("Incomplete closed paper snapshot.");
  const seen=new Set<string>(), positions=new Set<string>();
  const inputs=rows.map(row=>{
    if(!row.requestId||!row.positionId||!row.opportunityVersionId||seen.has(row.requestId)||positions.has(row.positionId)||
       !Number.isSafeInteger(row.revision)||row.revision<1||!Number.isSafeInteger(row.quantity)||row.quantity<1||
       (row.direction!=="long"&&row.direction!=="short")||!Number.isFinite(Date.parse(row.closedAt))) throw new TypeError("Invalid closed paper identity.");
    seen.add(row.requestId);positions.add(row.positionId);
    const entry=finite(row.entryPrice),exit=finite(row.exitPrice),entryCharge=finite(row.entrySimulatedCharges),exitCharge=finite(row.exitSimulatedCharges);
    if(entry<=0||exit<=0||entryCharge<0||exitCharge<0)throw new TypeError("Invalid closed paper inputs.");
    const gross=finite((row.direction==="long"?exit-entry:entry-exit)*row.quantity);
    const charges=finite(entryCharge+exitCharge),net=finite(gross-charges);
    if(!equivalent(gross,finite(row.grossRealizedPnl))||!equivalent(net,finite(row.netRealizedPnl)))throw new TypeError("Recorded paper result cannot be reproduced.");
    return {requestId:row.requestId,positionId:row.positionId,opportunityVersionId:row.opportunityVersionId,revision:row.revision,direction:row.direction,
      quantity:row.quantity,entry,exit,entryCharge,exitCharge,closedAt:row.closedAt,gross,charges,net};
  }).sort((a,b)=>a.requestId<b.requestId?-1:a.requestId>b.requestId?1:0);
  let gross=0,charges=0,net=0;
  for(const row of inputs){gross=finite(gross+row.gross);charges=finite(charges+row.charges);net=finite(net+row.net);}
  if(!equivalent(gross,finite(portfolio.summary.grossRealizedPnl))||!equivalent(charges,finite(portfolio.summary.realizedSimulatedCharges))||
    !equivalent(net,finite(portfolio.summary.netRealizedPnl)))throw new TypeError("Portfolio totals cannot be reproduced.");
  const canonicalInputs=inputs.map(({requestId,positionId,opportunityVersionId,revision,direction,quantity,entry,exit,entryCharge,exitCharge,closedAt})=>
    [requestId,positionId,opportunityVersionId,revision,direction,quantity,entry,exit,entryCharge,exitCharge,closedAt]);
  const bytes=new TextEncoder().encode(JSON.stringify([closedPaperAuditVersion,canonicalInputs]));
  const inputHash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(b=>b.toString(16).padStart(2,"0")).join("");
  return {methodologyVersion:closedPaperAuditVersion,executionMode:"paper" as const,recordCount:inputs.length,inputHash,
    gross,charges,net,inputs};
}
