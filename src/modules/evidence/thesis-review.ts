import { requireIso8601Timestamp } from "../../domain/validation";

export const thesisReviewVersion = "thesis-evidence-review-v1";
const MAX_ASSUMPTIONS = 32;
const MAX_OBSERVATIONS = 256;
const MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;
const identifier = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;

export interface ThesisAssumption {
  readonly id: string;
  readonly maxEvidenceAgeMs: number;
}
export interface ThesisObservation {
  readonly id: string;
  readonly assumptionId: string;
  readonly sourceId: string;
  readonly observedAt: string;
  readonly availableAt: string;
  readonly stance: "supports" | "contradicts" | "neutral";
  readonly sourceRights: "permitted" | "unconfirmed";
}
export interface ThesisReviewInput {
  readonly publicationId: string;
  readonly contentSha256: string;
  readonly publishedAt: string;
  readonly asOf: string;
  readonly assumptions: readonly ThesisAssumption[];
  readonly observations: readonly ThesisObservation[];
}
export type AssumptionStatus = "supported" | "contradicted" | "conflicting" | "stale" | "unassessed";
export interface AssumptionReview {
  readonly id: string;
  readonly status: AssumptionStatus;
  readonly supportingEvidenceIds: readonly string[];
  readonly contradictingEvidenceIds: readonly string[];
  readonly neutralEvidenceIds: readonly string[];
  readonly staleEvidenceIds: readonly string[];
}

function requireId(value: string): string {
  if (typeof value !== "string" || !identifier.test(value)) throw new TypeError("Invalid evidence identifier.");
  return value;
}

// Date.parse truncates fractions to milliseconds. Preserve the remaining
// precision for ordering and replay cutoffs, including timezone offsets.
export function thesisInstant(value: string): bigint {
  const normalized = requireIso8601Timestamp(value, "evidence timestamp");
  const fraction = /\.(\d{1,9})(?:Z|[+-]\d{2}:\d{2})$/.exec(normalized)?.[1] ?? "";
  return BigInt(Date.parse(normalized)) * 1_000_000n + BigInt(fraction.padEnd(9, "0").slice(3));
}
const compareId = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/**
 * Deterministic research-review foundation, not a price prediction, financial
 * score, recommendation or execution permission. Callers must already have
 * authorized the publication and each observation. No provider access here.
 * Future/unlicensed evidence cannot contribute to a historical review.
 */
export function evaluateThesis(input: ThesisReviewInput) {
  requireId(input.publicationId);
  if (typeof input.contentSha256 !== "string" || !/^[0-9a-f]{64}$/.test(input.contentSha256)) {
    throw new TypeError("Invalid publication fingerprint.");
  }
  const published = thesisInstant(input.publishedAt);
  const asOf = thesisInstant(input.asOf);
  if (asOf < published) throw new RangeError("Review precedes publication.");
  if (!Array.isArray(input.assumptions) || input.assumptions.length > MAX_ASSUMPTIONS ||
      !Array.isArray(input.observations) || input.observations.length > MAX_OBSERVATIONS) {
    throw new RangeError("Thesis review exceeds capacity.");
  }
  const assumptions = new Map<string, ThesisAssumption>();
  for (const assumption of input.assumptions) {
    requireId(assumption.id);
    if (assumptions.has(assumption.id) || !Number.isSafeInteger(assumption.maxEvidenceAgeMs) ||
        assumption.maxEvidenceAgeMs < 1 || assumption.maxEvidenceAgeMs > MAX_AGE_MS) {
      throw new TypeError("Invalid assumption policy.");
    }
    assumptions.set(assumption.id, assumption);
  }
  const seen = new Set<string>();
  const buckets = new Map<string, { fresh: ThesisObservation[]; stale: string[] }>();
  for (const id of assumptions.keys()) buckets.set(id, { fresh: [], stale: [] });
  for (const observation of input.observations) {
    requireId(observation.id);
    requireId(observation.sourceId);
    const policy = assumptions.get(observation.assumptionId);
    if (!policy || seen.has(observation.id) ||
        !["supports", "contradicts", "neutral"].includes(observation.stance) ||
        !["permitted", "unconfirmed"].includes(observation.sourceRights)) {
      throw new TypeError("Invalid observation.");
    }
    seen.add(observation.id);
    const observed = thesisInstant(observation.observedAt);
    const available = thesisInstant(observation.availableAt);
    if (available < observed) throw new RangeError("Evidence availability precedes observation.");
    if (available > asOf || observation.sourceRights !== "permitted") continue;
    const bucket = buckets.get(policy.id)!;
    if (asOf - observed > BigInt(policy.maxEvidenceAgeMs) * 1_000_000n) bucket.stale.push(observation.id);
    else bucket.fresh.push(observation);
  }
  const reviews: AssumptionReview[] = [...assumptions.keys()].sort(compareId).map(id => {
    const {fresh, stale} = buckets.get(id)!;
    const ids = (stance: ThesisObservation["stance"]) => fresh.filter(item => item.stance === stance).map(item => item.id).sort(compareId);
    const supportingEvidenceIds = ids("supports");
    const contradictingEvidenceIds = ids("contradicts");
    const neutralEvidenceIds = ids("neutral");
    const status: AssumptionStatus = contradictingEvidenceIds.length
      ? supportingEvidenceIds.length ? "conflicting" : "contradicted"
      : supportingEvidenceIds.length ? "supported"
      : stale.length ? "stale" : "unassessed";
    return {id, status, supportingEvidenceIds, contradictingEvidenceIds, neutralEvidenceIds, staleEvidenceIds: stale.sort(compareId)};
  });
  const status = reviews.some(r => r.status === "contradicted" || r.status === "conflicting") ? "review_required"
    : reviews.length === 0 ? "unassessed"
    : reviews.every(r => r.status === "supported") ? "evidence_current" : "incomplete";
  return {
    methodologyVersion: thesisReviewVersion,
    publicationId: input.publicationId,
    contentSha256: input.contentSha256,
    asOf: requireIso8601Timestamp(input.asOf, "asOf"),
    publicationAgeMs: Number((asOf - published) / 1_000_000n),
    status,
    assumptions: reviews,
    executionPermission: false as const
  };
}
