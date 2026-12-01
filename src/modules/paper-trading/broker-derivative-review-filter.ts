import {
  classifyBrokerDerivativeReviewOutcome
} from "./broker-derivative-review-analytics";
import {
  parseBrokerDerivativePaperJournalEntry,
  type BrokerDerivativePaperJournalEntry
} from "./broker-derivative-paper-journal";

export type BrokerDerivativeReviewOutcomeFilter =
  | "all"
  | "win"
  | "loss"
  | "breakeven";
export type BrokerDerivativeReviewDirectionFilter = "all" | "long" | "short";
export type BrokerDerivativeReviewExitFilter =
  | "all"
  | "manual"
  | "stop_loss"
  | "target";
export type BrokerDerivativeReviewNoteFilter = "all" | "reviewed" | "unreviewed";
export type BrokerDerivativeReviewExchangeFilter = "all" | "NFO" | "BFO";
export type BrokerDerivativeReviewInstrumentTypeFilter =
  | "all"
  | "CE"
  | "PE"
  | "FUT";
export type BrokerDerivativeReviewSort =
  | "newest"
  | "oldest"
  | "best_net"
  | "worst_net";

export interface BrokerDerivativeReviewFilter {
  readonly query: string;
  readonly outcome: BrokerDerivativeReviewOutcomeFilter;
  readonly direction: BrokerDerivativeReviewDirectionFilter;
  readonly exitReason: BrokerDerivativeReviewExitFilter;
  readonly notes: BrokerDerivativeReviewNoteFilter;
  readonly exchange: BrokerDerivativeReviewExchangeFilter;
  readonly instrumentType: BrokerDerivativeReviewInstrumentTypeFilter;
  readonly closedFrom: string;
  readonly closedTo: string;
  readonly sort: BrokerDerivativeReviewSort;
}

export const brokerDerivativeReviewQueryLimit = 120;
export const brokerDerivativeReviewMarketTimeZone = "Asia/Kolkata";

export const defaultBrokerDerivativeReviewFilter: BrokerDerivativeReviewFilter =
  Object.freeze({
    query: "",
    outcome: "all",
    direction: "all",
    exitReason: "all",
    notes: "all",
    exchange: "all",
    instrumentType: "all",
    closedFrom: "",
    closedTo: "",
    sort: "newest"
  });

const outcomeFilters = new Set<BrokerDerivativeReviewOutcomeFilter>([
  "all", "win", "loss", "breakeven"
]);
const directionFilters = new Set<BrokerDerivativeReviewDirectionFilter>([
  "all", "long", "short"
]);
const exitFilters = new Set<BrokerDerivativeReviewExitFilter>([
  "all", "manual", "stop_loss", "target"
]);
const noteFilters = new Set<BrokerDerivativeReviewNoteFilter>([
  "all", "reviewed", "unreviewed"
]);
const exchangeFilters = new Set<BrokerDerivativeReviewExchangeFilter>([
  "all", "NFO", "BFO"
]);
const instrumentTypeFilters = new Set<BrokerDerivativeReviewInstrumentTypeFilter>([
  "all", "CE", "PE", "FUT"
]);
const sorts = new Set<BrokerDerivativeReviewSort>([
  "newest", "oldest", "best_net", "worst_net"
]);

const indiaOffsetMs = 5.5 * 60 * 60 * 1000;

function parseReviewDate(value: unknown) {
  if (typeof value !== "string") {
    throw new TypeError("Derivative review date filter must be a string.");
  }
  if (value === "") return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError("Derivative review date filter must use YYYY-MM-DD.");
  }
  const startMs = Date.parse(value + "T00:00:00+05:30");
  if (!Number.isFinite(startMs) ||
      new Date(startMs + indiaOffsetMs).toISOString().slice(0, 10) !== value) {
    throw new TypeError("Derivative review date filter is not a valid India-market calendar date.");
  }
  return value;
}

function reviewDateStartMs(value: string) {
  return Date.parse(value + "T00:00:00+05:30");
}

export function parseBrokerDerivativeReviewFilter(value: unknown): BrokerDerivativeReviewFilter {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Derivative review filter must be an object.");
  }
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !==
      "closedFrom,closedTo,direction,exchange,exitReason,instrumentType,notes,outcome,query,sort" ||
      typeof raw.query !== "string" ||
      Array.from(raw.query).length > brokerDerivativeReviewQueryLimit ||
      !outcomeFilters.has(raw.outcome as BrokerDerivativeReviewOutcomeFilter) ||
      !directionFilters.has(raw.direction as BrokerDerivativeReviewDirectionFilter) ||
      !exitFilters.has(raw.exitReason as BrokerDerivativeReviewExitFilter) ||
      !noteFilters.has(raw.notes as BrokerDerivativeReviewNoteFilter) ||
      !exchangeFilters.has(raw.exchange as BrokerDerivativeReviewExchangeFilter) ||
      !instrumentTypeFilters.has(
        raw.instrumentType as BrokerDerivativeReviewInstrumentTypeFilter
      ) ||
      !sorts.has(raw.sort as BrokerDerivativeReviewSort)) {
    throw new TypeError("Derivative review filter contains unsupported values.");
  }

  const closedFrom = parseReviewDate(raw.closedFrom);
  const closedTo = parseReviewDate(raw.closedTo);
  if (closedFrom && closedTo && closedFrom > closedTo) {
    throw new RangeError("Derivative review closed-date range is inverted.");
  }

  return Object.freeze({
    query: raw.query.trim(),
    outcome: raw.outcome as BrokerDerivativeReviewOutcomeFilter,
    direction: raw.direction as BrokerDerivativeReviewDirectionFilter,
    exitReason: raw.exitReason as BrokerDerivativeReviewExitFilter,
    notes: raw.notes as BrokerDerivativeReviewNoteFilter,
    exchange: raw.exchange as BrokerDerivativeReviewExchangeFilter,
    instrumentType:
      raw.instrumentType as BrokerDerivativeReviewInstrumentTypeFilter,
    closedFrom,
    closedTo,
    sort: raw.sort as BrokerDerivativeReviewSort
  });
}

function requireValidatedEntries(
  entriesInput: readonly unknown[]
): BrokerDerivativePaperJournalEntry[] {
  if (!Array.isArray(entriesInput)) {
    throw new TypeError("Derivative review filtering requires an array of journal entries.");
  }
  const parsed = entriesInput.map(parseBrokerDerivativePaperJournalEntry);
  if (parsed.some(entry => entry === null)) {
    throw new TypeError("Derivative review filtering received an invalid journal entry.");
  }
  const entries = parsed as BrokerDerivativePaperJournalEntry[];
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) {
    throw new TypeError("Derivative review filtering received duplicate journal identities.");
  }
  return entries;
}

function searchableText(entry: BrokerDerivativePaperJournalEntry) {
  const draft = entry.position.draft;
  return [
    draft.symbol,
    draft.name,
    draft.exchange,
    draft.instrumentType,
    draft.segment,
    draft.expiry,
    String(draft.strike),
    draft.direction,
    entry.position.exitReason,
    ...entry.notes.map(note => note.note)
  ].join("\n").toLowerCase();
}

function tieBreak(left: BrokerDerivativePaperJournalEntry, right: BrokerDerivativePaperJournalEntry) {
  return left.id.localeCompare(right.id);
}

function comparator(sort: BrokerDerivativeReviewSort) {
  return (
    left: BrokerDerivativePaperJournalEntry,
    right: BrokerDerivativePaperJournalEntry
  ) => {
    if (sort === "newest" || sort === "oldest") {
      const delta = Date.parse(left.position.closedAt) - Date.parse(right.position.closedAt);
      return (sort === "newest" ? -delta : delta) || tieBreak(left, right);
    }
    const delta =
      left.position.netResultAfterPlanCosts - right.position.netResultAfterPlanCosts;
    return (sort === "best_net" ? -delta : delta) || tieBreak(left, right);
  };
}

export function filterBrokerDerivativeReviewEntries(
  entriesInput: readonly unknown[],
  filterInput: BrokerDerivativeReviewFilter
): BrokerDerivativePaperJournalEntry[] {
  const entries = requireValidatedEntries(entriesInput);
  const filter = parseBrokerDerivativeReviewFilter(filterInput);
  const query = filter.query.toLowerCase();
  const closedFromMs = filter.closedFrom
    ? reviewDateStartMs(filter.closedFrom)
    : null;
  const closedToExclusiveMs = filter.closedTo
    ? reviewDateStartMs(filter.closedTo) + 24 * 60 * 60 * 1000
    : null;

  return entries.filter(entry => {
    const draft = entry.position.draft;
    const closedMs = Date.parse(entry.position.closedAt);

    if (query && !searchableText(entry).includes(query)) return false;
    if (filter.outcome !== "all" &&
        classifyBrokerDerivativeReviewOutcome(
          entry.position.netResultAfterPlanCosts
        ) !== filter.outcome) {
      return false;
    }
    if (filter.direction !== "all" && draft.direction !== filter.direction) {
      return false;
    }
    if (filter.exitReason !== "all" &&
        entry.position.exitReason !== filter.exitReason) {
      return false;
    }
    if (filter.notes === "reviewed" && entry.notes.length === 0) return false;
    if (filter.notes === "unreviewed" && entry.notes.length > 0) return false;
    if (filter.exchange !== "all" && draft.exchange !== filter.exchange) return false;
    if (filter.instrumentType !== "all" &&
        draft.instrumentType !== filter.instrumentType) {
      return false;
    }
    if (closedFromMs !== null && closedMs < closedFromMs) return false;
    if (closedToExclusiveMs !== null && closedMs >= closedToExclusiveMs) return false;
    return true;
  }).sort(comparator(filter.sort));
}
