import {
  appendAssumptionRevision, appendResearchObservation, validateResearchScope,
  type ResearchHistory, type ResearchObservation, type ResearchScope
} from "./research-records";
import type { ThesisAssumption } from "./thesis-review";

/** Internal adapter contract. Not an authentication or storage implementation.
 * The adapter must authenticate the server-resolved actor, authorize the exact
 * scope, acquire the scope lock, read current grants and a trusted clock, then
 * atomically persist the callback's append or roll back on any error. Grant
 * revocation must share the transaction's isolation boundary. No retries with
 * stale snapshots, and no history is returned to the external caller. */
export interface ResearchWriteSnapshot {
  readonly history: ResearchHistory;
  readonly recordedAt: string;
  readonly permittedSources: ReadonlySet<string>;
}
export interface ResearchWriteReceipt {
  readonly version: number;
  readonly revision: number;
}
export interface ResearchWriteStore {
  transact(
    actorId: string,
    scope: ResearchScope,
    mutate: (snapshot: ResearchWriteSnapshot) => {
      readonly next: ResearchHistory;
      readonly receipt: ResearchWriteReceipt;
    }
  ): Promise<ResearchWriteReceipt>;
}

type ObservationInput = Omit<ResearchObservation, "recordedAt" | "sourceRights">;
export type ResearchCommand =
  | { readonly kind: "revise"; readonly expectedVersion: number; readonly assumptions: readonly ThesisAssumption[] }
  | { readonly kind: "observe"; readonly expectedVersion: number; readonly observation: ObservationInput };

export class ResearchWriteConflict extends Error {
  constructor() {
    super("Research history version conflict.");
    this.name = "ResearchWriteConflict";
  }
}

/** Every append advances the version, including observations within the same
 * assumption revision. The version is scoped to the complete bounded history;
 * it is not reusable across scopes or a future compacted-history adapter. */
export function researchWriteVersion(history: ResearchHistory): number {
  return history.revisions.length + history.observations.length;
}

export async function writeResearchRecord(
  store: ResearchWriteStore,
  actorId: string,
  scope: ResearchScope,
  command: ResearchCommand
): Promise<ResearchWriteReceipt> {
  if (typeof actorId !== "string" || !actorId || actorId.length > 128 ||
      !Number.isSafeInteger(command.expectedVersion) || command.expectedVersion < 0) {
    throw new TypeError("Invalid research write request.");
  }
  // Capture only declared fields before awaiting storage. The server, not a
  // request body, must resolve actor and scope before invoking this service.
  const target: ResearchScope = { tenantId: scope.tenantId, publicationId: scope.publicationId,
    contentSha256: scope.contentSha256, publishedAt: scope.publishedAt };
  validateResearchScope(target);
  const expected = command.expectedVersion;
  let apply: (snapshot: ResearchWriteSnapshot) => ResearchHistory;
  if (command.kind === "revise") {
    if (!Array.isArray(command.assumptions) || command.assumptions.length > 32) {
      throw new RangeError("Invalid assumption capacity.");
    }
    const assumptions = command.assumptions.map(a => ({ id: a.id, maxEvidenceAgeMs: a.maxEvidenceAgeMs }));
    apply = ({history, recordedAt}) =>
      appendAssumptionRevision(history, target, history.revisions.length, recordedAt, assumptions);
  } else if (command.kind === "observe") {
    const { id, assumptionId, sourceId, observedAt, availableAt, stance, artifactSha256 } = command.observation;
    apply = ({history, recordedAt, permittedSources}) => {
      if (!permittedSources.has(sourceId)) throw new Error("Research source not permitted.");
      return appendResearchObservation(history, target, history.revisions.length, {
        id, assumptionId, sourceId, observedAt, availableAt, stance, artifactSha256,
        recordedAt, sourceRights: "permitted"
      });
    };
  } else {
    throw new TypeError("Unsupported research command.");
  }
  return store.transact(actorId, target, snapshot => {
    if (researchWriteVersion(snapshot.history) !== expected) throw new ResearchWriteConflict();
    const next = apply(snapshot);
    const version = researchWriteVersion(next);
    if (version !== expected + 1) throw new Error("Invalid research append.");
    return { next, receipt: { version, revision: next.revisions.length } };
  });
}
