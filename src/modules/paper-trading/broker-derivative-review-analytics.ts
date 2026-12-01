import {
  parseBrokerDerivativePaperJournalEntry,
  type BrokerDerivativePaperJournalEntry
} from "./broker-derivative-paper-journal";

export type BrokerDerivativeReviewOutcome = "win" | "loss" | "breakeven";

export interface BrokerDerivativeReviewSequencePoint {
  readonly entryId: string;
  readonly symbol: string;
  readonly closedAt: string;
  readonly netScenario: number;
  readonly cumulativeNetScenario: number;
  readonly drawdownFromPriorPeak: number;
}

export interface BrokerDerivativeReviewDirectionSummary {
  readonly count: number;
  readonly netScenario: number;
}

export interface BrokerDerivativeReviewAnalytics {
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
  readonly exitReasons: Readonly<Record<"manual" | "stop_loss" | "target", number>>;
  readonly directions: Readonly<Record<"long" | "short", BrokerDerivativeReviewDirectionSummary>>;
  readonly entriesWithNotes: number;
  readonly totalReviewNotes: number;
  readonly reviewNoteCoverage: number;
  readonly sequence: readonly BrokerDerivativeReviewSequencePoint[];
}

const resultTolerance = 1e-9;

function requireValidatedEntries(
  entriesInput: readonly unknown[]
): BrokerDerivativePaperJournalEntry[] {
  if (!Array.isArray(entriesInput)) {
    throw new TypeError("Derivative review analytics require an array of journal entries.");
  }
  const parsed = entriesInput.map(parseBrokerDerivativePaperJournalEntry);
  if (parsed.some(entry => entry === null)) {
    throw new TypeError("Derivative review analytics received an invalid journal entry.");
  }
  const entries = parsed as BrokerDerivativePaperJournalEntry[];
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) {
    throw new TypeError("Derivative review analytics received duplicate journal identities.");
  }
  return entries;
}

export function classifyBrokerDerivativeReviewOutcome(value: number): BrokerDerivativeReviewOutcome {
  if (value > resultTolerance) return "win";
  if (value < -resultTolerance) return "loss";
  return "breakeven";
}

export function calculateBrokerDerivativeReviewAnalytics(
  entriesInput: readonly unknown[]
): BrokerDerivativeReviewAnalytics {
  const entries = requireValidatedEntries(entriesInput);
  const exitReasons = { manual: 0, stop_loss: 0, target: 0 };
  const directions = {
    long: { count: 0, netScenario: 0 },
    short: { count: 0, netScenario: 0 }
  };
  if (entries.length === 0) {
    return Object.freeze({
      total: 0,
      wins: 0,
      losses: 0,
      breakeven: 0,
      winRate: 0,
      totalNetScenario: 0,
      averageNetScenario: 0,
      bestNetScenario: 0,
      worstNetScenario: 0,
      averageHoldMs: 0,
      maxSequenceDrawdown: 0,
      exitReasons: Object.freeze(exitReasons),
      directions: Object.freeze({
        long: Object.freeze(directions.long),
        short: Object.freeze(directions.short)
      }),
      entriesWithNotes: 0,
      totalReviewNotes: 0,
      reviewNoteCoverage: 0,
      sequence: Object.freeze([])
    });
  }

  let wins = 0;
  let losses = 0;
  let breakeven = 0;
  let totalNetScenario = 0;
  let totalHoldMs = 0;
  let entriesWithNotes = 0;
  let totalReviewNotes = 0;
  let bestNetScenario = Number.NEGATIVE_INFINITY;
  let worstNetScenario = Number.POSITIVE_INFINITY;

  for (const entry of entries) {
    const result = entry.position.netResultAfterPlanCosts;
    if (!Number.isFinite(result)) {
      throw new RangeError("Derivative review result is outside supported numeric bounds.");
    }
    const holdMs = Date.parse(entry.position.closedAt) - Date.parse(entry.position.openedAt);
    if (!Number.isFinite(holdMs) || holdMs < 0) {
      throw new RangeError("Derivative review holding period is invalid.");
    }
    const classified = classifyBrokerDerivativeReviewOutcome(result);
    if (classified === "win") wins += 1;
    else if (classified === "loss") losses += 1;
    else breakeven += 1;
    exitReasons[entry.position.exitReason] += 1;
    const direction = entry.position.draft.direction;
    directions[direction].count += 1;
    directions[direction].netScenario += result;
    if (entry.notes.length > 0) entriesWithNotes += 1;
    totalReviewNotes += entry.notes.length;
    totalNetScenario += result;
    totalHoldMs += holdMs;
    bestNetScenario = Math.max(bestNetScenario, result);
    worstNetScenario = Math.min(worstNetScenario, result);
  }

  const chronological = [...entries].sort((left, right) => {
    const byTime = Date.parse(left.position.closedAt) - Date.parse(right.position.closedAt);
    return byTime || left.id.localeCompare(right.id);
  });
  let cumulative = 0;
  let peak = 0;
  let maxSequenceDrawdown = 0;
  const sequence: BrokerDerivativeReviewSequencePoint[] = [];
  for (const entry of chronological) {
    cumulative += entry.position.netResultAfterPlanCosts;
    if (!Number.isFinite(cumulative)) {
      throw new RangeError("Derivative review cumulative scenario is outside supported numeric bounds.");
    }
    peak = Math.max(peak, cumulative);
    const drawdown = Math.max(0, peak - cumulative);
    maxSequenceDrawdown = Math.max(maxSequenceDrawdown, drawdown);
    sequence.push(Object.freeze({
      entryId: entry.id,
      symbol: entry.position.draft.symbol,
      closedAt: entry.position.closedAt,
      netScenario: entry.position.netResultAfterPlanCosts,
      cumulativeNetScenario: cumulative,
      drawdownFromPriorPeak: drawdown
    }));
  }

  return Object.freeze({
    total: entries.length,
    wins,
    losses,
    breakeven,
    winRate: wins / entries.length,
    totalNetScenario,
    averageNetScenario: totalNetScenario / entries.length,
    bestNetScenario,
    worstNetScenario,
    averageHoldMs: totalHoldMs / entries.length,
    maxSequenceDrawdown,
    exitReasons: Object.freeze(exitReasons),
    directions: Object.freeze({
      long: Object.freeze({ ...directions.long }),
      short: Object.freeze({ ...directions.short })
    }),
    entriesWithNotes,
    totalReviewNotes,
    reviewNoteCoverage: entriesWithNotes / entries.length,
    sequence: Object.freeze(sequence)
  });
}
