import { createResearchAudit, verifyResearchAudit, MAX_RESEARCH_AUDIT_BYTES } from "./research-audit";
import { validateResearchScope, type ResearchHistory, type ResearchScope } from "./research-records";
import { thesisInstant } from "./thesis-review";

export interface ResearchReadSnapshot {
  readonly history: ResearchHistory;
  readonly permittedSources: ReadonlySet<string>;
  readonly serverNow: string;
}

/** Trusted internal adapter only. Authenticate and authorize the actor for the
 * exact scope before invoking project. Use one consistent snapshot for history,
 * the clock and current grants. Before returning the projected result, recheck
 * membership and grant generation under the adapter's isolation boundary;
 * if either changed, reject the result. Never return the raw snapshot. */
export interface ResearchReadStore {
  withAuthorizedSnapshot<T>(
    actorId: string,
    scope: ResearchScope,
    project: (snapshot: ResearchReadSnapshot) => Promise<T>
  ): Promise<T>;
}

function prepare(actorId: string, scope: ResearchScope, asOf: string) {
  if (typeof actorId !== "string" || !actorId || actorId.length > 128) {
    throw new TypeError("Invalid research reader.");
  }
  const target: ResearchScope = {
    tenantId: scope.tenantId, publicationId: scope.publicationId,
    contentSha256: scope.contentSha256, publishedAt: scope.publishedAt
  };
  validateResearchScope(target);
  const cutoff = thesisInstant(asOf);
  if (cutoff < thesisInstant(target.publishedAt)) throw new RangeError("Review precedes publication.");
  return { target, cutoff };
}

function requireKnownTime(cutoff: bigint, snapshot: ResearchReadSnapshot) {
  if (cutoff > thesisInstant(snapshot.serverNow)) throw new RangeError("Future research review denied.");
}

/** An authorized internal projection, not an HTTP disclosure permission.
 * The adapter must fail closed on a changed authorization snapshot. */
export async function readResearchAudit(store: ResearchReadStore, actorId: string, scope: ResearchScope, asOf: string) {
  const { target, cutoff } = prepare(actorId, scope, asOf);
  return store.withAuthorizedSnapshot(actorId, target, async snapshot => {
    requireKnownTime(cutoff, snapshot);
    return createResearchAudit(snapshot.history, target, asOf, snapshot.permittedSources);
  });
}

/** The expected digest must come from a separately trusted receipt registry,
 * not from the submitted receipt. This does not authenticate a data provider. */
export async function checkResearchAudit(
  store: ResearchReadStore, actorId: string, scope: ResearchScope, asOf: string,
  receipt: string, expectedDigest: string
): Promise<boolean> {
  try {
    if (typeof receipt !== "string" || receipt.length > MAX_RESEARCH_AUDIT_BYTES ||
      new TextEncoder().encode(receipt).byteLength > MAX_RESEARCH_AUDIT_BYTES ||
      typeof expectedDigest !== "string" || !/^[0-9a-f]{64}$/.test(expectedDigest)) return false;
    const { target, cutoff } = prepare(actorId, scope, asOf);
    return await store.withAuthorizedSnapshot(actorId, target, async snapshot => {
      requireKnownTime(cutoff, snapshot);
      return verifyResearchAudit(receipt, snapshot.history, target, asOf, snapshot.permittedSources, expectedDigest);
    });
  } catch { return false; }
}
