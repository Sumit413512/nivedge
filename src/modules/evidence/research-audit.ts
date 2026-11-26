import { replayResearchHistory, type ResearchHistory, type ResearchScope } from "./research-records";
import { verifyThesisReplay } from "./thesis-replay";

export const researchAuditVersion = "research-audit-v1";
export const MAX_RESEARCH_AUDIT_BYTES = 524288;
type Projection = Awaited<ReturnType<typeof replayResearchHistory>>;
interface AuditPayload {
  readonly version: typeof researchAuditVersion;
  readonly tenantId: string;
  readonly revision: number;
  readonly replay: Projection["replay"];
  readonly artifacts: Projection["artifacts"];
  readonly independentlyAuthenticated: false;
}
function bounded(value: string) {
  if (typeof value !== "string" || value.length > MAX_RESEARCH_AUDIT_BYTES ||
    new TextEncoder().encode(value).byteLength > MAX_RESEARCH_AUDIT_BYTES) throw new RangeError("Research audit exceeds capacity.");
  return value;
}
async function sha256(text: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),
    x=>x.toString(16).padStart(2,"0")).join("");
}
/** Internal receipt only. No storage, signing, external disclosure or rights grant.
 * Resolve scope and permitted sources from a trusted authority before calling. */
export async function createResearchAudit(history: ResearchHistory, scope: ResearchScope, asOf: string, permittedSources: ReadonlySet<string>) {
  const tenantId=scope.tenantId;
  const selected=await replayResearchHistory(history,scope,asOf,permittedSources);
  const payload:AuditPayload={version:researchAuditVersion,tenantId,revision:selected.revision,
    replay:selected.replay,artifacts:selected.artifacts,independentlyAuthenticated:false};
  const auditSha256=await sha256(bounded(JSON.stringify(payload)));
  const record={...payload,auditSha256};
  bounded(JSON.stringify(record));
  return record;
}
/** Verify against authorized history, not a caller's self-asserted digest.
 * This is a current-entitlement check and may reject a previously valid receipt
 * after source revocation. Exact canonical JSON is required by this version. */
export async function verifyResearchAudit(text:string, history:ResearchHistory, scope:ResearchScope, asOf:string, permittedSources:ReadonlySet<string>, expectedDigest:string) {
  try {
    const record=JSON.parse(bounded(text));
    if (!record || record.version!==researchAuditVersion || record.tenantId!==scope.tenantId ||
      record.auditSha256!==expectedDigest || !/^[0-9a-f]{64}$/.test(expectedDigest)) return false;
    if (!await verifyThesisReplay(JSON.stringify(record.replay))) return false;
    const regenerated=await createResearchAudit(history,scope,asOf,permittedSources);
    return regenerated.auditSha256===expectedDigest && JSON.stringify(record)===JSON.stringify(regenerated);
  }catch{return false;}
}
