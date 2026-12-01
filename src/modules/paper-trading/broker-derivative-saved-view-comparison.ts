import {
  calculateBrokerDerivativeReviewAnalytics
} from "./broker-derivative-review-analytics";
import {
  defaultBrokerDerivativeReviewFilter,
  filterBrokerDerivativeReviewEntries
} from "./broker-derivative-review-filter";
import {
  calculateBrokerDerivativePlanVsExitReview
} from "./broker-derivative-plan-vs-exit-review";
import {
  parseBrokerDerivativeReviewPreset,
  type BrokerDerivativeReviewPreset
} from "./broker-derivative-review-presets";
import {
  calculateBrokerDerivativeRiskNormalizedReview
} from "./broker-derivative-risk-normalized-review";
import type {
  BrokerDerivativePaperJournalEntry
} from "./broker-derivative-paper-journal";

export interface BrokerDerivativeSavedViewMetrics {
  readonly total: number;
  readonly winRate: number;
  readonly averageNetR: number;
  readonly averageHoldMs: number;
  readonly reviewCoverage: number;
  readonly averageAbsoluteEntryDeviationTicks: number;
  readonly averageAdverseEntryDeviationTicks: number;
  readonly manualCrossedSavedBoundaryRate: number;
}

export interface BrokerDerivativeSavedViewDelta {
  readonly winRate: number | null;
  readonly averageNetR: number | null;
  readonly averageHoldMs: number | null;
  readonly reviewCoverage: number | null;
  readonly averageAbsoluteEntryDeviationTicks: number | null;
  readonly averageAdverseEntryDeviationTicks: number | null;
  readonly manualCrossedSavedBoundaryRate: number | null;
}

export interface BrokerDerivativeSavedViewPopulationOverlap {
  readonly shared: number;
  readonly leftOnly: number;
  readonly rightOnly: number;
  readonly union: number;
  readonly overlapRate: number;
  readonly identicalPopulation: boolean;
}

export interface BrokerDerivativeSavedViewComparisonSide {
  readonly preset: BrokerDerivativeReviewPreset;
  readonly metrics: BrokerDerivativeSavedViewMetrics;
}

export interface BrokerDerivativeSavedViewComparison {
  readonly left: BrokerDerivativeSavedViewComparisonSide;
  readonly right: BrokerDerivativeSavedViewComparisonSide;
  readonly overlap: BrokerDerivativeSavedViewPopulationOverlap;
  readonly delta: BrokerDerivativeSavedViewDelta;
}

function requirePreset(
  input: unknown,
  label: "left" | "right"
): BrokerDerivativeReviewPreset {
  const parsed = parseBrokerDerivativeReviewPreset(input);
  if (!parsed) {
    throw new TypeError(
      "Derivative saved-view comparison received an invalid " + label + " saved view."
    );
  }
  return parsed;
}

function metrics(
  entries: readonly BrokerDerivativePaperJournalEntry[]
): BrokerDerivativeSavedViewMetrics {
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
  left: BrokerDerivativeSavedViewMetrics,
  right: BrokerDerivativeSavedViewMetrics
): BrokerDerivativeSavedViewDelta {
  if (left.total === 0 || right.total === 0) {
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
    winRate: right.winRate - left.winRate,
    averageNetR: right.averageNetR - left.averageNetR,
    averageHoldMs: right.averageHoldMs - left.averageHoldMs,
    reviewCoverage: right.reviewCoverage - left.reviewCoverage,
    averageAbsoluteEntryDeviationTicks:
      right.averageAbsoluteEntryDeviationTicks -
      left.averageAbsoluteEntryDeviationTicks,
    averageAdverseEntryDeviationTicks:
      right.averageAdverseEntryDeviationTicks -
      left.averageAdverseEntryDeviationTicks,
    manualCrossedSavedBoundaryRate:
      right.manualCrossedSavedBoundaryRate -
      left.manualCrossedSavedBoundaryRate
  });
}

function populationOverlap(
  leftEntries: readonly BrokerDerivativePaperJournalEntry[],
  rightEntries: readonly BrokerDerivativePaperJournalEntry[]
): BrokerDerivativeSavedViewPopulationOverlap {
  const leftIds = new Set(leftEntries.map(entry => entry.id));
  const rightIds = new Set(rightEntries.map(entry => entry.id));
  let shared = 0;
  for (const id of leftIds) {
    if (rightIds.has(id)) shared += 1;
  }
  const leftOnly = leftIds.size - shared;
  const rightOnly = rightIds.size - shared;
  const union = shared + leftOnly + rightOnly;
  const overlapRate = union === 0 ? 0 : shared / union;

  if (!Number.isFinite(overlapRate) || overlapRate < 0 || overlapRate > 1) {
    throw new RangeError("Derivative saved-view overlap rate is invalid.");
  }

  return Object.freeze({
    shared,
    leftOnly,
    rightOnly,
    union,
    overlapRate,
    identicalPopulation:
      leftIds.size === rightIds.size &&
      shared === leftIds.size
  });
}

export function calculateBrokerDerivativeSavedViewComparison(
  entriesInput: readonly unknown[],
  leftPresetInput: unknown,
  rightPresetInput: unknown
): BrokerDerivativeSavedViewComparison {
  const entries = filterBrokerDerivativeReviewEntries(
    entriesInput,
    defaultBrokerDerivativeReviewFilter
  );
  const leftPreset = requirePreset(leftPresetInput, "left");
  const rightPreset = requirePreset(rightPresetInput, "right");

  if (leftPreset.id === rightPreset.id) {
    throw new RangeError(
      "Derivative saved-view comparison requires two different saved views."
    );
  }

  const leftEntries = filterBrokerDerivativeReviewEntries(
    entries,
    leftPreset.filter
  );
  const rightEntries = filterBrokerDerivativeReviewEntries(
    entries,
    rightPreset.filter
  );
  const leftMetrics = metrics(leftEntries);
  const rightMetrics = metrics(rightEntries);

  return Object.freeze({
    left: Object.freeze({
      preset: leftPreset,
      metrics: leftMetrics
    }),
    right: Object.freeze({
      preset: rightPreset,
      metrics: rightMetrics
    }),
    overlap: populationOverlap(leftEntries, rightEntries),
    delta: delta(leftMetrics, rightMetrics)
  });
}
