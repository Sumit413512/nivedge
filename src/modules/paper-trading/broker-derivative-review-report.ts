import {
  calculateBrokerDerivativeReviewAnalytics
} from "./broker-derivative-review-analytics";
import {
  filterBrokerDerivativeReviewEntries,
  parseBrokerDerivativeReviewFilter,
  type BrokerDerivativeReviewFilter
} from "./broker-derivative-review-filter";
import {
  calculateBrokerDerivativeRiskNormalizedReview
} from "./broker-derivative-risk-normalized-review";
import type {
  BrokerDerivativePaperJournalEntry
} from "./broker-derivative-paper-journal";

export const brokerDerivativeReviewReportFormat =
  "nivedge-broker-derivative-review-report";
export const brokerDerivativeReviewReportVersion = 2;
export const brokerDerivativeReviewReportByteLimit = 2_000_000;

export interface BrokerDerivativeReviewReportScope {
  readonly kind: "journal" | "contract";
  readonly instrument: string | null;
}

export interface BrokerDerivativeReviewReportRow {
  readonly entryId: string;
  readonly symbol: string;
  readonly exchange: "NFO" | "BFO";
  readonly instrumentType: "CE" | "PE" | "FUT";
  readonly expiry: string;
  readonly strike: number | null;
  readonly direction: "long" | "short";
  readonly lots: number;
  readonly intendedEntryPrice: number;
  readonly simulatedEntryPrice: number;
  readonly exitPrice: number;
  readonly exitReason: "manual" | "stop_loss" | "target";
  readonly openedAt: string;
  readonly closedAt: string;
  readonly archivedAt: string;
  readonly netScenario: number;
  readonly riskAtSimulatedEntry: number;
  readonly netR: number;
  readonly targetR: number | null;
  readonly absoluteEntryDeviationTicks: number;
  readonly adverseEntryDeviationTicks: number;
  readonly reviewNoteCount: number;
  readonly reviewed: boolean;
}

export interface BrokerDerivativeReviewReport {
  readonly format: typeof brokerDerivativeReviewReportFormat;
  readonly version: typeof brokerDerivativeReviewReportVersion;
  readonly generatedAt: string;
  readonly accountingBoundary:
    "SIMULATED REVIEW ONLY — NOT BROKER STATEMENT / NOT ACCOUNT HISTORY";
  readonly privacyBoundary:
    "REVIEW NOTE TEXT EXCLUDED — COUNTS ONLY";
  readonly restorable: false;
  readonly scope: BrokerDerivativeReviewReportScope;
  readonly filter: BrokerDerivativeReviewFilter;
  readonly summary: {
    readonly total: number;
    readonly wins: number;
    readonly losses: number;
    readonly breakeven: number;
    readonly winRate: number;
    readonly totalNetScenario: number;
    readonly averageNetScenario: number;
    readonly bestNetScenario: number;
    readonly worstNetScenario: number;
    readonly averageHoldMs: number;
    readonly maxSequenceDrawdown: number;
    readonly longCount: number;
    readonly longNetScenario: number;
    readonly shortCount: number;
    readonly shortNetScenario: number;
    readonly entriesWithNotes: number;
    readonly totalReviewNotes: number;
    readonly reviewNoteCoverage: number;
    readonly manualExits: number;
    readonly stopLossExits: number;
    readonly targetExits: number;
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
  };
  readonly rows: readonly BrokerDerivativeReviewReportRow[];
}

function byteLength(value: string) {
  return new TextEncoder().encode(value).byteLength;
}

function reportTimestamp(nowMs: number) {
  if (!Number.isFinite(nowMs) || nowMs < 0) {
    throw new RangeError("Derivative review report time is invalid.");
  }
  return new Date(nowMs).toISOString();
}

function validateScope(
  instrumentInput?: string | null
): BrokerDerivativeReviewReportScope {
  if (instrumentInput == null) {
    return Object.freeze({ kind: "journal", instrument: null });
  }
  if (typeof instrumentInput !== "string") {
    throw new TypeError("Derivative review report scope is invalid.");
  }
  const instrument = instrumentInput.trim().toUpperCase();
  if (!instrument ||
      instrument.length > 180 ||
      /[\u0000-\u001F\u007F]/.test(instrument) ||
      !/^(NFO|BFO):[A-Z0-9_.-]{1,160}$/.test(instrument)) {
    throw new TypeError("Derivative review report scope is invalid.");
  }
  return Object.freeze({ kind: "contract", instrument });
}

function reportRows(
  entries: readonly BrokerDerivativePaperJournalEntry[]
): BrokerDerivativeReviewReportRow[] {
  const risk = calculateBrokerDerivativeRiskNormalizedReview(entries);
  const byEntryId = new Map(risk.entries.map(item => [item.entryId, item] as const));

  return entries.map(entry => {
    const normalized = byEntryId.get(entry.id);
    if (!normalized) {
      throw new TypeError("Derivative review report could not bind normalized risk evidence.");
    }
    const draft = entry.position.draft;
    return Object.freeze({
      entryId: entry.id,
      symbol: draft.symbol,
      exchange: draft.exchange,
      instrumentType: draft.instrumentType,
      expiry: draft.expiry,
      strike: draft.strike,
      direction: draft.direction,
      lots: draft.lots,
      intendedEntryPrice: draft.entry,
      simulatedEntryPrice: entry.position.entry.price,
      exitPrice: entry.position.exit.price,
      exitReason: entry.position.exitReason,
      openedAt: entry.position.openedAt,
      closedAt: entry.position.closedAt,
      archivedAt: entry.archivedAt,
      netScenario: entry.position.netResultAfterPlanCosts,
      riskAtSimulatedEntry: normalized.riskAtSimulatedEntry,
      netR: normalized.netR,
      targetR: normalized.targetR,
      absoluteEntryDeviationTicks: normalized.absoluteEntryDeviationTicks,
      adverseEntryDeviationTicks: normalized.adverseEntryDeviationTicks,
      reviewNoteCount: entry.notes.length,
      reviewed: entry.notes.length > 0
    });
  });
}

export function createBrokerDerivativeReviewReport(
  scopedEntriesInput: readonly unknown[],
  filterInput: BrokerDerivativeReviewFilter,
  instrumentInput: string | null = null,
  nowMs = Date.now()
): BrokerDerivativeReviewReport {
  const filter = parseBrokerDerivativeReviewFilter(filterInput);
  const entries = filterBrokerDerivativeReviewEntries(scopedEntriesInput, filter);
  const analytics = calculateBrokerDerivativeReviewAnalytics(entries);
  const risk = calculateBrokerDerivativeRiskNormalizedReview(entries);

  const report: BrokerDerivativeReviewReport = Object.freeze({
    format: brokerDerivativeReviewReportFormat,
    version: brokerDerivativeReviewReportVersion,
    generatedAt: reportTimestamp(nowMs),
    accountingBoundary:
      "SIMULATED REVIEW ONLY — NOT BROKER STATEMENT / NOT ACCOUNT HISTORY",
    privacyBoundary:
      "REVIEW NOTE TEXT EXCLUDED — COUNTS ONLY",
    restorable: false,
    scope: validateScope(instrumentInput),
    filter,
    summary: Object.freeze({
      total: analytics.total,
      wins: analytics.wins,
      losses: analytics.losses,
      breakeven: analytics.breakeven,
      winRate: analytics.winRate,
      totalNetScenario: analytics.totalNetScenario,
      averageNetScenario: analytics.averageNetScenario,
      bestNetScenario: analytics.bestNetScenario,
      worstNetScenario: analytics.worstNetScenario,
      averageHoldMs: analytics.averageHoldMs,
      maxSequenceDrawdown: analytics.maxSequenceDrawdown,
      longCount: analytics.directions.long.count,
      longNetScenario: analytics.directions.long.netScenario,
      shortCount: analytics.directions.short.count,
      shortNetScenario: analytics.directions.short.netScenario,
      entriesWithNotes: analytics.entriesWithNotes,
      totalReviewNotes: analytics.totalReviewNotes,
      reviewNoteCoverage: analytics.reviewNoteCoverage,
      manualExits: analytics.exitReasons.manual,
      stopLossExits: analytics.exitReasons.stop_loss,
      targetExits: analytics.exitReasons.target,
      totalRiskAtSimulatedEntry: risk.totalRiskAtSimulatedEntry,
      averageRiskAtSimulatedEntry: risk.averageRiskAtSimulatedEntry,
      averageNetR: risk.averageNetR,
      bestNetR: risk.bestNetR,
      worstNetR: risk.worstNetR,
      profitFactor: risk.profitFactor,
      targetDefinedCount: risk.targetDefinedCount,
      averageTargetR: risk.averageTargetR,
      averageAbsoluteEntryDeviationTicks:
        risk.averageAbsoluteEntryDeviationTicks,
      averageAdverseEntryDeviationTicks:
        risk.averageAdverseEntryDeviationTicks
    }),
    rows: Object.freeze(reportRows(entries))
  });

  const serialized = JSON.stringify(report);
  if (byteLength(serialized) > brokerDerivativeReviewReportByteLimit) {
    throw new RangeError("Derivative review report exceeds the supported export size.");
  }
  return report;
}

export function serializeBrokerDerivativeReviewReportJson(
  report: BrokerDerivativeReviewReport
): string {
  const serialized = JSON.stringify(report, null, 2);
  if (byteLength(serialized) > brokerDerivativeReviewReportByteLimit) {
    throw new RangeError("Derivative review report exceeds the supported export size.");
  }
  return serialized;
}

function csvCell(value: string | number | boolean | null) {
  if (value === null) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@]/.test(text)) {
    text = "'" + text;
  }
  return /[",\r\n]/.test(text)
    ? '"' + text.replaceAll('"', '""') + '"'
    : text;
}

export function serializeBrokerDerivativeReviewReportCsv(
  report: BrokerDerivativeReviewReport
): string {
  const header = [
    "symbol",
    "exchange",
    "instrument_type",
    "expiry",
    "strike",
    "direction",
    "lots",
    "intended_entry_price",
    "simulated_entry_price",
    "exit_price",
    "exit_reason",
    "opened_at",
    "closed_at",
    "archived_at",
    "net_scenario",
    "risk_at_simulated_entry",
    "net_r",
    "target_r",
    "absolute_entry_deviation_ticks",
    "adverse_entry_deviation_ticks",
    "review_note_count",
    "reviewed"
  ];

  const lines = [
    [
      "# NIVEDGE derivative review report",
      report.accountingBoundary,
      report.privacyBoundary,
      "generated=" + report.generatedAt,
      "scope=" + (report.scope.instrument ?? "journal"),
      "filters=" + JSON.stringify(report.filter)
    ].map(csvCell).join(","),
    header.join(","),
    ...report.rows.map(row => [
      row.symbol,
      row.exchange,
      row.instrumentType,
      row.expiry,
      row.strike,
      row.direction,
      row.lots,
      row.intendedEntryPrice,
      row.simulatedEntryPrice,
      row.exitPrice,
      row.exitReason,
      row.openedAt,
      row.closedAt,
      row.archivedAt,
      row.netScenario,
      row.riskAtSimulatedEntry,
      row.netR,
      row.targetR,
      row.absoluteEntryDeviationTicks,
      row.adverseEntryDeviationTicks,
      row.reviewNoteCount,
      row.reviewed
    ].map(csvCell).join(","))
  ];

  const serialized = lines.join("\r\n") + "\r\n";
  if (byteLength(serialized) > brokerDerivativeReviewReportByteLimit) {
    throw new RangeError("Derivative review report exceeds the supported export size.");
  }
  return serialized;
}
