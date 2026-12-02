import {
  createOptionPaperPlanReference,
  optionPaperPlanPriceAligned,
  optionPaperPlanQuantityAligned,
  type OptionPaperPlanReference
} from "../options/option-paper-plan-reference";
import {
  draftKey,
  type ManualDraft
} from "./manual-drafts";

export interface ManualDraftReferenceEvidence {
  readonly draftKey: string;
  readonly reference: OptionPaperPlanReference;
  readonly attachedAt: string;
}

export interface ManualDraftReferenceComparison {
  readonly entryDifference: number;
  readonly entryDifferenceTicks: number;
  readonly plannedLots: number;
  readonly relation: "above" | "below" | "equal";
}

const storageKey = "nivedge.manual-paper-draft-reference-evidence.v1";
const limit = 30;
const rawLimit = 96_000;
const evidenceFields = new Set(["draftKey", "reference", "attachedAt"]);

function validTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 64 &&
    /(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function canonicalReference(value: unknown): OptionPaperPlanReference | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  try {
    return createOptionPaperPlanReference(
      value as OptionPaperPlanReference
    );
  } catch {
    return null;
  }
}

function referenceDraftKey(
  reference: OptionPaperPlanReference
): string {
  return draftKey({
    symbol: reference.underlying,
    expiry: reference.expiry,
    strike: reference.strike,
    optionSide: reference.optionSide
  });
}

function readEvidence(
  value: unknown
): ManualDraftReferenceEvidence | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (
    Object.keys(raw).length !== evidenceFields.size ||
    Object.keys(raw).some(key => !evidenceFields.has(key)) ||
    typeof raw.draftKey !== "string" ||
    raw.draftKey.length < 1 ||
    raw.draftKey.length > 512 ||
    !validTimestamp(raw.attachedAt)
  ) {
    return null;
  }

  const reference = canonicalReference(raw.reference);
  if (!reference || raw.draftKey !== referenceDraftKey(reference)) return null;

  return Object.freeze({
    draftKey: raw.draftKey,
    reference,
    attachedAt: raw.attachedAt
  });
}

function evidenceMatchesDraft(
  evidence: ManualDraftReferenceEvidence,
  draft: ManualDraft
): boolean {
  if (evidence.draftKey !== draftKey(draft)) return false;
  const reference = evidence.reference;
  if (
    reference.underlying !== draft.symbol ||
    reference.expiry !== draft.expiry ||
    reference.strike !== draft.strike ||
    reference.optionSide !== draft.optionSide
  ) {
    return false;
  }
  if (!optionPaperPlanQuantityAligned(draft.quantity, reference.lotSize)) {
    return false;
  }
  if (!optionPaperPlanPriceAligned(draft.entry, reference.tickSize)) {
    return false;
  }
  if (!optionPaperPlanPriceAligned(draft.stop, reference.tickSize)) {
    return false;
  }
  if (
    draft.target !== null &&
    !optionPaperPlanPriceAligned(draft.target, reference.tickSize)
  ) {
    return false;
  }
  return true;
}

function readAll(): ManualDraftReferenceEvidence[] {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(storageKey);
  } catch {
    return [];
  }
  if (!raw || raw.length > rawLimit) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed) || parsed.length > limit) return [];

  const evidence = parsed.map(readEvidence);
  if (evidence.some(item => item === null)) return [];

  const valid = evidence as ManualDraftReferenceEvidence[];
  if (new Set(valid.map(item => item.draftKey)).size !== valid.length) {
    return [];
  }
  return valid;
}

export function calculateManualDraftReferenceComparison(
  draft: ManualDraft,
  evidence: ManualDraftReferenceEvidence
): ManualDraftReferenceComparison | null {
  if (!evidenceMatchesDraft(evidence, draft)) return null;

  const reference = evidence.reference;
  const entryDifference = draft.entry - reference.price;
  const rawTicks = entryDifference / reference.tickSize;
  const entryDifferenceTicks = Math.round(rawTicks);
  const plannedLots = draft.quantity / reference.lotSize;

  if (
    !Number.isFinite(entryDifference) ||
    !Number.isFinite(rawTicks) ||
    Math.abs(rawTicks - entryDifferenceTicks) > 1e-8 ||
    !Number.isSafeInteger(plannedLots) ||
    plannedLots < 1
  ) {
    return null;
  }

  return Object.freeze({
    entryDifference,
    entryDifferenceTicks,
    plannedLots,
    relation:
      entryDifferenceTicks > 0
        ? "above"
        : entryDifferenceTicks < 0
          ? "below"
          : "equal"
  });
}

export function readManualDraftReferenceEvidence(
  draft: ManualDraft
): ManualDraftReferenceEvidence | null {
  const key = draftKey(draft);
  const evidence = readAll().find(item => item.draftKey === key);
  return evidence && evidenceMatchesDraft(evidence, draft)
    ? evidence
    : null;
}

export function saveManualDraftReferenceEvidence(
  draft: ManualDraft,
  referenceInput: OptionPaperPlanReference,
  attachedAt = new Date().toISOString()
): ManualDraftReferenceEvidence {
  const reference = createOptionPaperPlanReference(referenceInput);
  if (!validTimestamp(attachedAt)) {
    throw new TypeError("Invalid reference-evidence attachment timestamp.");
  }

  const evidence = Object.freeze({
    draftKey: referenceDraftKey(reference),
    reference,
    attachedAt
  });
  if (!evidenceMatchesDraft(evidence, draft)) {
    throw new TypeError(
      "Broker reference evidence does not match the saved paper draft."
    );
  }

  const current = readAll().filter(
    item => item.draftKey !== evidence.draftKey
  );
  if (current.length >= limit) {
    throw new RangeError("Session reference-evidence limit reached.");
  }
  sessionStorage.setItem(
    storageKey,
    JSON.stringify([evidence, ...current])
  );
  return evidence;
}

export function removeManualDraftReferenceEvidence(
  key: string
): ManualDraftReferenceEvidence[] {
  if (
    typeof key !== "string" ||
    key.length < 1 ||
    key.length > 512
  ) {
    throw new TypeError("Invalid paper-draft evidence key.");
  }
  const remaining = readAll().filter(item => item.draftKey !== key);
  sessionStorage.setItem(storageKey, JSON.stringify(remaining));
  return remaining;
}
