import {
  calculateBrokerDerivativeReviewAnalytics
} from "./broker-derivative-review-analytics";
import {
  filterBrokerDerivativeReviewEntries,
  parseBrokerDerivativeReviewFilter,
  type BrokerDerivativeReviewFilter
} from "./broker-derivative-review-filter";
import type {
  BrokerDerivativePaperJournalEntry
} from "./broker-derivative-paper-journal";

export const brokerDerivativeReviewReportFormat =
  "nivedge-broker-derivative-review-report";
export const brokerDerivativeReviewReportVersion = 1;
export const brokerDerivativeReviewReportByteLimit = 2_000_000;

export interface BrokerDerivativeReviewReportScope {
  readonly kind: "journal" | "contract";
  readonly instrument: string | null;
}

export interface BrokerDerivativeReviewReportRow {
  readonly entryId: string;
  readonly symbol: string;
  readonly exchange: string;
  readonly instrumentType: string;
  readonly expiry: string;
  readonly strike: number | null;
  readonly direction: "long" | "short";
  readonly lots: number;
  readonly entryPrice: number;
  readonly exitPrice: number;
  readonly exitReason: "manual" | "stop_loss" | "target";
  readonly openedAt: string;
  readonly closedAt: string;
  readonly archivedAt: string;
  readonly netScenario: number;
  readonly reviewNotes: readonly {
    readonly createdAt: string;
    readonly note: string;
  }[];
}

export interface BrokerDerivativeReviewReport {
  readonly format: typeof brokerDerivativeReviewReportFormat;
  readonly version: typeof brokerDerivativeReviewReportVersion;
  readonly generatedAt: string;
  readonly accountingBoundary:
    "SIMULATED REVIEW ONLY — NOT BROKER P&L / NOT ACCOUNT HISTORY";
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
  };
  readonly rows: readonly BrokerDerivativeReviewReportRow[];
}

function byteLength(value: string) {
  return new TextEncoder().encode(value).byteLength;
}

function validatedTimestamp(nowMs: number) {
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
  const instrument = instrumentInput.trim();
  if (!instrument || instrument.length > 180 || /[\u0000-\u001F\u007F]/.test(instrument)) {
    throw new TypeError("Derivative review report scope is invalid.");
  }
  return Object.freeze({ kind: "contract", instrument });
}

function reportRows(
  entries: readonly BrokerDerivativePaperJournalEntry[]
): BrokerDerivativeReviewReportRow[] {
  return entries.map(entry => Object.freeze({
    entryId: entry.id,
    symbol: entry.position.draft.symbol,
    exchange: entry.position.draft.exchange,
    instrumentType: entry.position.draft.instrumentType,
    expiry: entry.position.draft.expiry,
    strike: entry.position.draft.strike,
    direction: entry.position.draft.direction,
    lots: entry.position.draft.lots,
    entryPrice: entry.position.entry.price,
    exitPrice: entry.position.exit.price,
    exitReason: entry.position.exitReason,
    openedAt: entry.position.openedAt,
    closedAt: entry.position.closedAt,
    archivedAt: entry.archivedAt,
    netScenario: entry.position.netResultAfterPlanCosts,
    reviewNotes: Object.freeze(entry.notes.map(note => Object.freeze({
      createdAt: note.createdAt,
      note: note.note
    })))
  }));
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
  const report: BrokerDerivativeReviewReport = Object.freeze({
    format: brokerDerivativeReviewReportFormat,
    version: brokerDerivativeReviewReportVersion,
    generatedAt: validatedTimestamp(nowMs),
    accountingBoundary:
      "SIMULATED REVIEW ONLY — NOT BROKER P&L / NOT ACCOUNT HISTORY",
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
      targetExits: analytics.exitReasons.target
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

function csvCell(value: string | number) {
  const text = String(value);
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
    "entry_price",
    "exit_price",
    "exit_reason",
    "opened_at",
    "closed_at",
    "archived_at",
    "net_scenario",
    "review_note_count",
    "review_notes"
  ];
  const lines = [
    [
      "# NIVEDGE derivative review report",
      report.accountingBoundary,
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
      row.strike ?? "",
      row.direction,
      row.lots,
      row.entryPrice,
      row.exitPrice,
      row.exitReason,
      row.openedAt,
      row.closedAt,
      row.archivedAt,
      row.netScenario,
      row.reviewNotes.length,
      row.reviewNotes.map(note => note.createdAt + " — " + note.note).join(" | ")
    ].map(csvCell).join(","))
  ];
  const serialized = lines.join("\r\n") + "\r\n";
  if (byteLength(serialized) > brokerDerivativeReviewReportByteLimit) {
    throw new RangeError("Derivative review report exceeds the supported export size.");
  }
  return serialized;
}
