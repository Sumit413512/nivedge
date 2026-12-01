import {
  calculateBrokerDerivativeRiskNormalizedEntry
} from "./broker-derivative-risk-normalized-review";
import {
  parseBrokerDerivativePaperJournalEntry,
  type BrokerDerivativePaperJournalEntry
} from "./broker-derivative-paper-journal";

export type BrokerDerivativePlanExitPattern =
  | "stop_boundary_exit"
  | "target_boundary_exit"
  | "manual_inside_plan"
  | "manual_after_stop_boundary"
  | "manual_after_target_boundary";

export interface BrokerDerivativePlanVsExitEntry {
  readonly entryId: string;
  readonly symbol: string;
  readonly direction: "long" | "short";
  readonly exitReason: "manual" | "stop_loss" | "target";
  readonly pattern: BrokerDerivativePlanExitPattern;
  readonly savedEntry: number;
  readonly simulatedEntry: number;
  readonly savedStop: number;
  readonly savedTarget: number | null;
  readonly simulatedExit: number;
  readonly absoluteEntryDeviationTicks: number;
  readonly adverseEntryDeviationTicks: number;
  readonly netR: number;
  readonly reviewNoteCount: number;
  readonly closedAt: string;
}

export interface BrokerDerivativePlanVsExitReview {
  readonly total: number;
  readonly manualCount: number;
  readonly stopBoundaryExitCount: number;
  readonly targetBoundaryExitCount: number;
  readonly manualInsidePlanCount: number;
  readonly manualAfterStopBoundaryCount: number;
  readonly manualAfterTargetBoundaryCount: number;
  readonly manualInsidePlanRate: number;
  readonly manualCrossedSavedBoundaryRate: number;
  readonly targetDefinedCount: number;
  readonly averageAbsoluteEntryDeviationTicks: number;
  readonly averageAdverseEntryDeviationTicks: number;
  readonly averageNetR: number;
  readonly entriesWithNotes: number;
  readonly reviewCoverage: number;
  readonly entries: readonly BrokerDerivativePlanVsExitEntry[];
}

function requireValidatedEntries(
  entriesInput: readonly unknown[]
): BrokerDerivativePaperJournalEntry[] {
  if (!Array.isArray(entriesInput)) {
    throw new TypeError("Plan-vs-exit review requires an array of derivative journal entries.");
  }
  const parsed = entriesInput.map(parseBrokerDerivativePaperJournalEntry);
  if (parsed.some(entry => entry === null)) {
    throw new TypeError("Plan-vs-exit review received an invalid derivative journal entry.");
  }
  const entries = parsed as BrokerDerivativePaperJournalEntry[];
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) {
    throw new TypeError("Plan-vs-exit review received duplicate derivative journal identities.");
  }
  return entries;
}

function manualBoundaryPattern(
  entry: BrokerDerivativePaperJournalEntry
): BrokerDerivativePlanExitPattern {
  const position = entry.position;
  const draft = position.draft;
  const exit = position.exit.price;

  if (draft.direction === "long") {
    if (exit <= draft.stop) return "manual_after_stop_boundary";
    if (draft.target !== null && exit >= draft.target) {
      return "manual_after_target_boundary";
    }
    return "manual_inside_plan";
  }

  if (exit >= draft.stop) return "manual_after_stop_boundary";
  if (draft.target !== null && exit <= draft.target) {
    return "manual_after_target_boundary";
  }
  return "manual_inside_plan";
}

export function classifyBrokerDerivativePlanExitPattern(
  value: unknown
): BrokerDerivativePlanExitPattern {
  const entry = parseBrokerDerivativePaperJournalEntry(value);
  if (!entry) {
    throw new TypeError("Plan-vs-exit classification received an invalid derivative journal entry.");
  }
  if (entry.position.exitReason === "stop_loss") return "stop_boundary_exit";
  if (entry.position.exitReason === "target") return "target_boundary_exit";
  return manualBoundaryPattern(entry);
}

export function calculateBrokerDerivativePlanVsExitReview(
  entriesInput: readonly unknown[]
): BrokerDerivativePlanVsExitReview {
  const validated = requireValidatedEntries(entriesInput);

  if (validated.length === 0) {
    return Object.freeze({
      total: 0,
      manualCount: 0,
      stopBoundaryExitCount: 0,
      targetBoundaryExitCount: 0,
      manualInsidePlanCount: 0,
      manualAfterStopBoundaryCount: 0,
      manualAfterTargetBoundaryCount: 0,
      manualInsidePlanRate: 0,
      manualCrossedSavedBoundaryRate: 0,
      targetDefinedCount: 0,
      averageAbsoluteEntryDeviationTicks: 0,
      averageAdverseEntryDeviationTicks: 0,
      averageNetR: 0,
      entriesWithNotes: 0,
      reviewCoverage: 0,
      entries: Object.freeze([])
    });
  }

  let manualCount = 0;
  let stopBoundaryExitCount = 0;
  let targetBoundaryExitCount = 0;
  let manualInsidePlanCount = 0;
  let manualAfterStopBoundaryCount = 0;
  let manualAfterTargetBoundaryCount = 0;
  let targetDefinedCount = 0;
  let totalAbsoluteEntryDeviationTicks = 0;
  let totalAdverseEntryDeviationTicks = 0;
  let totalNetR = 0;
  let entriesWithNotes = 0;
  const rows: BrokerDerivativePlanVsExitEntry[] = [];

  for (const entry of validated) {
    const risk = calculateBrokerDerivativeRiskNormalizedEntry(entry);
    const pattern = classifyBrokerDerivativePlanExitPattern(entry);

    if (entry.position.exitReason === "manual") manualCount += 1;
    if (pattern === "stop_boundary_exit") stopBoundaryExitCount += 1;
    else if (pattern === "target_boundary_exit") targetBoundaryExitCount += 1;
    else if (pattern === "manual_inside_plan") manualInsidePlanCount += 1;
    else if (pattern === "manual_after_stop_boundary") manualAfterStopBoundaryCount += 1;
    else manualAfterTargetBoundaryCount += 1;

    if (entry.position.draft.target !== null) targetDefinedCount += 1;
    if (entry.notes.length > 0) entriesWithNotes += 1;
    totalAbsoluteEntryDeviationTicks += risk.absoluteEntryDeviationTicks;
    totalAdverseEntryDeviationTicks += risk.adverseEntryDeviationTicks;
    totalNetR += risk.netR;

    rows.push(Object.freeze({
      entryId: entry.id,
      symbol: entry.position.draft.symbol,
      direction: entry.position.draft.direction,
      exitReason: entry.position.exitReason,
      pattern,
      savedEntry: entry.position.draft.entry,
      simulatedEntry: entry.position.entry.price,
      savedStop: entry.position.draft.stop,
      savedTarget: entry.position.draft.target,
      simulatedExit: entry.position.exit.price,
      absoluteEntryDeviationTicks: risk.absoluteEntryDeviationTicks,
      adverseEntryDeviationTicks: risk.adverseEntryDeviationTicks,
      netR: risk.netR,
      reviewNoteCount: entry.notes.length,
      closedAt: entry.position.closedAt
    }));
  }

  const aggregates = [
    totalAbsoluteEntryDeviationTicks,
    totalAdverseEntryDeviationTicks,
    totalNetR
  ];
  if (!aggregates.every(Number.isFinite)) {
    throw new RangeError("Plan-vs-exit review aggregate is outside supported numeric bounds.");
  }

  const crossedManualBoundary =
    manualAfterStopBoundaryCount + manualAfterTargetBoundaryCount;

  return Object.freeze({
    total: validated.length,
    manualCount,
    stopBoundaryExitCount,
    targetBoundaryExitCount,
    manualInsidePlanCount,
    manualAfterStopBoundaryCount,
    manualAfterTargetBoundaryCount,
    manualInsidePlanRate:
      manualCount === 0 ? 0 : manualInsidePlanCount / manualCount,
    manualCrossedSavedBoundaryRate:
      manualCount === 0 ? 0 : crossedManualBoundary / manualCount,
    targetDefinedCount,
    averageAbsoluteEntryDeviationTicks:
      totalAbsoluteEntryDeviationTicks / validated.length,
    averageAdverseEntryDeviationTicks:
      totalAdverseEntryDeviationTicks / validated.length,
    averageNetR: totalNetR / validated.length,
    entriesWithNotes,
    reviewCoverage: entriesWithNotes / validated.length,
    entries: Object.freeze(rows.sort((left, right) =>
      Date.parse(right.closedAt) - Date.parse(left.closedAt) ||
      left.entryId.localeCompare(right.entryId)
    ))
  });
}
