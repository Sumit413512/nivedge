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
  readonly sort: BrokerDerivativeReviewSort;
}

export const brokerDerivativeReviewQueryLimit = 120;

export const defaultBrokerDerivativeReviewFilter: BrokerDerivativeReviewFilter =
  Object.freeze({
    query: "",
    outcome: "all",
    direction: "all",
    exitReason: "all",
    notes: "all",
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
const sorts = new Set<BrokerDerivativeReviewSort>([
  "newest", "oldest", "best_net", "worst_net"
]);

export function parseBrokerDerivativeReviewFilter(value: unknown): BrokerDerivativeReviewFilter {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Derivative review filter must be an object.");
  }
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !==
      "direction,exitReason,notes,outcome,query,sort" ||
      typeof raw.query !== "string" ||
      Array.from(raw.query).length > brokerDerivativeReviewQueryLimit ||
      !outcomeFilters.has(raw.outcome as BrokerDerivativeReviewOutcomeFilter) ||
      !directionFilters.has(raw.direction as BrokerDerivativeReviewDirectionFilter) ||
      !exitFilters.has(raw.exitReason as BrokerDerivativeReviewExitFilter) ||
      !noteFilters.has(raw.notes as BrokerDerivativeReviewNoteFilter) ||
      !sorts.has(raw.sort as BrokerDerivativeReviewSort)) {
    throw new TypeError("Derivative review filter contains unsupported values.");
  }
  return Object.freeze({
    query: raw.query.trim(),
    outcome: raw.outcome as BrokerDerivativeReviewOutcomeFilter,
    direction: raw.direction as BrokerDerivativeReviewDirectionFilter,
    exitReason: raw.exitReason as BrokerDerivativeReviewExitFilter,
    notes: raw.notes as BrokerDerivativeReviewNoteFilter,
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

  return entries.filter(entry => {
    if (query && !searchableText(entry).includes(query)) return false;
    if (filter.outcome !== "all" &&
        classifyBrokerDerivativeReviewOutcome(
          entry.position.netResultAfterPlanCosts
        ) !== filter.outcome) {
      return false;
    }
    if (filter.direction !== "all" &&
        entry.position.draft.direction !== filter.direction) {
      return false;
    }
    if (filter.exitReason !== "all" &&
        entry.position.exitReason !== filter.exitReason) {
      return false;
    }
    if (filter.notes === "reviewed" && entry.notes.length === 0) return false;
    if (filter.notes === "unreviewed" && entry.notes.length > 0) return false;
    return true;
  }).sort(comparator(filter.sort));
}
