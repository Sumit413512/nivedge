import { evaluateThesis, thesisInstant, type ThesisReviewInput } from "./thesis-review";

export const thesisReplayVersion = "thesis-replay-v1";
export const MAX_THESIS_REPLAY_BYTES = 262144;
const compare = (a: {id:string}, b: {id:string}) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

function bounded(text: string) {
  if (new TextEncoder().encode(text).byteLength > MAX_THESIS_REPLAY_BYTES) throw new RangeError("Replay exceeds capacity.");
  return text;
}

async function fingerprint(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
}

/**
 * A reproducible review record, not a signature or a source-authentication proof.
 * Only currently authorized, permitted observations known by the review cutoff
 * may be retained. Do not use this record as a future authorization grant.
 */
export async function createThesisReplay(input: ThesisReviewInput) {
  // Validate the complete candidate set before projecting eligible evidence.
  evaluateThesis(input);
  const cutoff = thesisInstant(input.asOf);
  const canonical: ThesisReviewInput = {
    publicationId: input.publicationId,
    contentSha256: input.contentSha256,
    publishedAt: input.publishedAt.trim(),
    asOf: input.asOf.trim(),
    assumptions: input.assumptions.map(a => ({id:a.id,maxEvidenceAgeMs:a.maxEvidenceAgeMs})).sort(compare),
    observations: input.observations
      .filter(o => o.sourceRights === "permitted" && thesisInstant(o.availableAt) <= cutoff)
      .map(o => ({
        id:o.id, assumptionId:o.assumptionId, sourceId:o.sourceId,
        observedAt:o.observedAt.trim(), availableAt:o.availableAt.trim(),
        stance:o.stance, sourceRights:o.sourceRights
      })).sort(compare)
  };
  const review = evaluateThesis(canonical);
  const payload = { version: thesisReplayVersion, independentlyAuthenticated: false as const,
    input: canonical, review };
  const contentSha256 = await fingerprint(bounded(JSON.stringify(payload)));
  const record = { ...payload, replaySha256: contentSha256 };
  bounded(JSON.stringify(record));
  return record;
}

function equalJson(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => equalJson(value, right[index]));
  }
  const a = left as Record<string, unknown>;
  const b = right as Record<string, unknown>;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b,key) && equalJson(a[key],b[key]));
}

/** Verification accepts bounded serialized JSON, never arbitrary object graphs.
 * An expected digest must come from a separately trusted record to establish
 * continuity with a previously observed replay. */
export async function verifyThesisReplay(text: string, expectedSha256?: string): Promise<boolean> {
  try {
    if (typeof text !== "string" || text.length > MAX_THESIS_REPLAY_BYTES) return false;
    const record = JSON.parse(bounded(text));
    if (!record || typeof record !== "object" || record.version !== thesisReplayVersion ||
        record.independentlyAuthenticated !== false || typeof record.replaySha256 !== "string" ||
        !/^[0-9a-f]{64}$/.test(record.replaySha256)) return false;
    if (expectedSha256 !== undefined && record.replaySha256 !== expectedSha256) return false;
    const generated = await createThesisReplay(record.input);
    return equalJson(record,generated);
  } catch { return false; }
}
