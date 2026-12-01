import {
  calculateBrokerDerivativeReviewAnalytics
} from "./broker-derivative-review-analytics";
import {
  calculateBrokerDerivativePlanVsExitReview
} from "./broker-derivative-plan-vs-exit-review";
import {
  calculateBrokerDerivativeRiskNormalizedReview
} from "./broker-derivative-risk-normalized-review";
import {
  parseBrokerDerivativePaperJournalEntry,
  type BrokerDerivativePaperJournalEntry
} from "./broker-derivative-paper-journal";

export interface BrokerDerivativeReviewScopeMetrics {
  readonly total: number;
  readonly winRate: number;
  readonly averageNetR: number;
  readonly averageHoldMs: number;
  readonly reviewCoverage: number;
  readonly averageAbsoluteEntryDeviationTicks: number;
  readonly averageAdverseEntryDeviationTicks: number;
  readonly manualCrossedSavedBoundaryRate: number;
}

export interface BrokerDerivativeReviewScopeDelta {
  readonly winRate: number | null;
  readonly averageNetR: number | null;
  readonly averageHoldMs: number | null;
  readonly reviewCoverage: number | null;
  readonly averageAbsoluteEntryDeviationTicks: number | null;
  readonly averageAdverseEntryDeviationTicks: number | null;
  readonly manualCrossedSavedBoundaryRate: number | null;
}

export interface BrokerDerivativeReviewScopeComparison {
  readonly baseline: BrokerDerivativeReviewScopeMetrics;
  readonly selected: BrokerDerivativeReviewScopeMetrics;
  readonly selectedShare: number;
  readonly identicalPopulation: boolean;
  readonly delta: BrokerDerivativeReviewScopeDelta;
}

function validateEntries(
  input: readonly unknown[],
  label: "baseline" | "selected"
): BrokerDerivativePaperJournalEntry[] {
  if (!Array.isArray(input)) {
    throw new TypeError("Derivative review scope comparison requires array inputs.");
  }
  const parsed = input.map(parseBrokerDerivativePaperJournalEntry);
  if (parsed.some(entry => entry === null)) {
    throw new TypeError(
      "Derivative review scope comparison received an invalid " + label + " entry."
    );
  }
  const entries = parsed as BrokerDerivativePaperJournalEntry[];
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) {
    throw new TypeError(
      "Derivative review scope comparison received duplicate " + label + " identities."
    );
  }
  return entries;
}

function metrics(
  entries: readonly BrokerDerivativePaperJournalEntry[]
): BrokerDerivativeReviewScopeMetrics {
  const analytics = calculateBrokerDerivativeReviewAnalytics(entries);
  const risk = calculateBrokerDerivativeRiskNormalizedReview(entries);
  const planExit = calculateBrokerDerivativePlanVsExitReview(entries);

  return Object.freeze({
    total: entries.length,
    winRate: analytics.winRate,
    averageNetR: risk.averageNetR,
    averageHoldMs: analytics.averageHoldMs,
    reviewCoverage: analytics.reviewNoteCoverage,
    averageAbsoluteEntryDeviationTicks:
      risk.averageAbsoluteEntryDeviationTicks,
    averageAdverseEntryDeviationTicks:
      risk.averageAdverseEntryDeviationTicks,
    manualCrossedSavedBoundaryRate:
      planExit.manualCrossedSavedBoundaryRate
  });
}

function delta(
  selected: BrokerDerivativeReviewScopeMetrics,
  baseline: BrokerDerivativeReviewScopeMetrics
): BrokerDerivativeReviewScopeDelta {
  if (selected.total === 0 || baseline.total === 0) {
    return Object.freeze({
      winRate: null,
      averageNetR: null,
      averageHoldMs: null,
      reviewCoverage: null,
      averageAbsoluteEntryDeviationTicks: null,
      averageAdverseEntryDeviationTicks: null,
      manualCrossedSavedBoundaryRate: null
    });
  }
  return Object.freeze({
    winRate: selected.winRate - baseline.winRate,
    averageNetR: selected.averageNetR - baseline.averageNetR,
    averageHoldMs: selected.averageHoldMs - baseline.averageHoldMs,
    reviewCoverage: selected.reviewCoverage - baseline.reviewCoverage,
    averageAbsoluteEntryDeviationTicks:
      selected.averageAbsoluteEntryDeviationTicks -
      baseline.averageAbsoluteEntryDeviationTicks,
    averageAdverseEntryDeviationTicks:
      selected.averageAdverseEntryDeviationTicks -
      baseline.averageAdverseEntryDeviationTicks,
    manualCrossedSavedBoundaryRate:
      selected.manualCrossedSavedBoundaryRate -
      baseline.manualCrossedSavedBoundaryRate
  });
}

export function calculateBrokerDerivativeReviewScopeComparison(
  baselineInput: readonly unknown[],
  selectedInput: readonly unknown[]
): BrokerDerivativeReviewScopeComparison {
  const baselineEntries = validateEntries(baselineInput, "baseline");
  const selectedEntries = validateEntries(selectedInput, "selected");
  const baselineById = new Map(
    baselineEntries.map(entry => [entry.id, entry] as const)
  );

  for (const selected of selectedEntries) {
    const baseline = baselineById.get(selected.id);
    if (!baseline) {
      throw new RangeError(
        "Selected derivative review entry is outside the full review scope."
      );
    }
    if (JSON.stringify(baseline) !== JSON.stringify(selected)) {
      throw new TypeError(
        "Selected derivative review entry conflicts with its full-scope snapshot."
      );
    }
  }

  const baseline = metrics(baselineEntries);
  const selected = metrics(selectedEntries);
  const selectedShare =
    baseline.total === 0 ? 0 : selected.total / baseline.total;

  if (!Number.isFinite(selectedShare) || selectedShare < 0 || selectedShare > 1) {
    throw new RangeError("Derivative review selected-share value is invalid.");
  }

  return Object.freeze({
    baseline,
    selected,
    selectedShare,
    identicalPopulation:
      baselineEntries.length === selectedEntries.length,
    delta: delta(selected, baseline)
  });
}
