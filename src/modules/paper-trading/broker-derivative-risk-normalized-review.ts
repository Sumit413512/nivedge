import { estimateBrokerDerivativeDraft } from "./broker-derivative-paper-drafts";
import {
  parseBrokerDerivativePaperJournalEntry,
  type BrokerDerivativePaperJournalEntry
} from "./broker-derivative-paper-journal";

export interface BrokerDerivativeRiskNormalizedEntry {
  readonly entryId: string;
  readonly symbol: string;
  readonly riskAtSimulatedEntry: number;
  readonly netR: number;
  readonly targetR: number | null;
  readonly absoluteEntryDeviationTicks: number;
  readonly adverseEntryDeviationTicks: number;
}

export interface BrokerDerivativeRiskNormalizedReview {
  readonly total: number;
  readonly totalRiskAtSimulatedEntry: number;
  readonly averageRiskAtSimulatedEntry: number;
  readonly averageNetR: number;
  readonly bestNetR: number;
  readonly worstNetR: number;
  readonly profitFactor: number | null;
  readonly targetDefinedCount: number;
  readonly averageTargetR: number | null;
  readonly averageAbsoluteEntryDeviationTicks: number;
  readonly averageAdverseEntryDeviationTicks: number;
  readonly entries: readonly BrokerDerivativeRiskNormalizedEntry[];
}

function requireValidatedEntry(value: unknown): BrokerDerivativePaperJournalEntry {
  const entry = parseBrokerDerivativePaperJournalEntry(value);
  if (!entry) {
    throw new TypeError("Risk-normalized derivative review received an invalid journal entry.");
  }
  return entry;
}

function directionalMove(
  direction: "long" | "short",
  from: number,
  to: number
) {
  return direction === "long" ? to - from : from - to;
}

export function calculateBrokerDerivativeRiskNormalizedEntry(
  value: unknown
): BrokerDerivativeRiskNormalizedEntry {
  const entry = requireValidatedEntry(value);
  const position = entry.position;
  const draft = position.draft;
  const estimate = estimateBrokerDerivativeDraft(draft);

  const stopMove = directionalMove(
    draft.direction,
    position.entry.price,
    draft.stop
  );
  if (!Number.isFinite(stopMove) || stopMove >= 0) {
    throw new RangeError("Validated simulated entry must remain on the safe side of its saved stop.");
  }

  const riskAtSimulatedEntry =
    Math.abs(stopMove) * estimate.totalUnits + estimate.costs;
  if (!Number.isFinite(riskAtSimulatedEntry) || riskAtSimulatedEntry <= 0) {
    throw new RangeError("Risk at simulated derivative entry is outside supported bounds.");
  }

  const netR = position.netResultAfterPlanCosts / riskAtSimulatedEntry;
  const targetR = draft.target === null
    ? null
    : (
      directionalMove(draft.direction, position.entry.price, draft.target) *
        estimate.totalUnits -
      estimate.costs
    ) / riskAtSimulatedEntry;

  const entryDeviationTicks =
    (position.entry.price - draft.entry) / draft.tickSize;
  const adverseEntryDeviationTicks =
    draft.direction === "long"
      ? entryDeviationTicks
      : -entryDeviationTicks;
  const absoluteEntryDeviationTicks = Math.abs(entryDeviationTicks);

  if (![netR, targetR ?? 0, absoluteEntryDeviationTicks, adverseEntryDeviationTicks]
    .every(Number.isFinite)) {
    throw new RangeError("Risk-normalized derivative review is outside supported numeric bounds.");
  }

  return Object.freeze({
    entryId: entry.id,
    symbol: draft.symbol,
    riskAtSimulatedEntry,
    netR,
    targetR,
    absoluteEntryDeviationTicks,
    adverseEntryDeviationTicks
  });
}

export function calculateBrokerDerivativeRiskNormalizedReview(
  entriesInput: readonly unknown[]
): BrokerDerivativeRiskNormalizedReview {
  if (!Array.isArray(entriesInput)) {
    throw new TypeError("Risk-normalized derivative review requires an array.");
  }
  const validated = entriesInput.map(requireValidatedEntry);
  if (new Set(validated.map(entry => entry.id)).size !== validated.length) {
    throw new TypeError("Risk-normalized derivative review received duplicate journal identities.");
  }
  if (validated.length === 0) {
    return Object.freeze({
      total: 0,
      totalRiskAtSimulatedEntry: 0,
      averageRiskAtSimulatedEntry: 0,
      averageNetR: 0,
      bestNetR: 0,
      worstNetR: 0,
      profitFactor: null,
      targetDefinedCount: 0,
      averageTargetR: null,
      averageAbsoluteEntryDeviationTicks: 0,
      averageAdverseEntryDeviationTicks: 0,
      entries: Object.freeze([])
    });
  }

  const entries = validated.map(calculateBrokerDerivativeRiskNormalizedEntry);
  let totalRiskAtSimulatedEntry = 0;
  let totalNetR = 0;
  let bestNetR = Number.NEGATIVE_INFINITY;
  let worstNetR = Number.POSITIVE_INFINITY;
  let positiveNet = 0;
  let negativeNet = 0;
  let targetDefinedCount = 0;
  let totalTargetR = 0;
  let totalAbsoluteEntryDeviationTicks = 0;
  let totalAdverseEntryDeviationTicks = 0;

  for (let index = 0; index < entries.length; index += 1) {
    const risk = entries[index];
    const journal = validated[index];
    totalRiskAtSimulatedEntry += risk.riskAtSimulatedEntry;
    totalNetR += risk.netR;
    bestNetR = Math.max(bestNetR, risk.netR);
    worstNetR = Math.min(worstNetR, risk.netR);
    if (journal.position.netResultAfterPlanCosts > 0) {
      positiveNet += journal.position.netResultAfterPlanCosts;
    } else if (journal.position.netResultAfterPlanCosts < 0) {
      negativeNet += journal.position.netResultAfterPlanCosts;
    }
    if (risk.targetR !== null) {
      targetDefinedCount += 1;
      totalTargetR += risk.targetR;
    }
    totalAbsoluteEntryDeviationTicks += risk.absoluteEntryDeviationTicks;
    totalAdverseEntryDeviationTicks += risk.adverseEntryDeviationTicks;
  }

  const aggregateValues = [
    totalRiskAtSimulatedEntry,
    totalNetR,
    bestNetR,
    worstNetR,
    positiveNet,
    negativeNet,
    totalTargetR,
    totalAbsoluteEntryDeviationTicks,
    totalAdverseEntryDeviationTicks
  ];
  if (!aggregateValues.every(Number.isFinite)) {
    throw new RangeError("Risk-normalized derivative review aggregate is outside supported bounds.");
  }

  return Object.freeze({
    total: entries.length,
    totalRiskAtSimulatedEntry,
    averageRiskAtSimulatedEntry: totalRiskAtSimulatedEntry / entries.length,
    averageNetR: totalNetR / entries.length,
    bestNetR,
    worstNetR,
    profitFactor: negativeNet < 0 ? positiveNet / Math.abs(negativeNet) : null,
    targetDefinedCount,
    averageTargetR: targetDefinedCount > 0 ? totalTargetR / targetDefinedCount : null,
    averageAbsoluteEntryDeviationTicks:
      totalAbsoluteEntryDeviationTicks / entries.length,
    averageAdverseEntryDeviationTicks:
      totalAdverseEntryDeviationTicks / entries.length,
    entries: Object.freeze(entries)
  });
}
