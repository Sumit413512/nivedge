import {
  classifyBrokerDerivativeReviewOutcome
} from "./broker-derivative-review-analytics";
import {
  calculateBrokerDerivativeRiskNormalizedEntry
} from "./broker-derivative-risk-normalized-review";
import {
  parseBrokerDerivativePaperJournalEntry,
  type BrokerDerivativePaperJournalEntry
} from "./broker-derivative-paper-journal";

export interface BrokerDerivativeReviewCohort {
  readonly exchange: "NFO" | "BFO";
  readonly underlying: string;
  readonly expiry: string;
  readonly instrumentType: "CE" | "PE" | "FUT";
  readonly count: number;
  readonly wins: number;
  readonly losses: number;
  readonly breakeven: number;
  readonly winRate: number;
  readonly totalNetScenario: number;
  readonly averageNetScenario: number;
  readonly averageNetR: number;
  readonly bestNetR: number;
  readonly worstNetR: number;
  readonly reviewedCount: number;
  readonly reviewCoverage: number;
  readonly longCount: number;
  readonly shortCount: number;
}

function requireValidatedEntries(
  entriesInput: readonly unknown[]
): BrokerDerivativePaperJournalEntry[] {
  if (!Array.isArray(entriesInput)) {
    throw new TypeError("Derivative review cohorts require an array of journal entries.");
  }
  const parsed = entriesInput.map(parseBrokerDerivativePaperJournalEntry);
  if (parsed.some(entry => entry === null)) {
    throw new TypeError("Derivative review cohorts received an invalid journal entry.");
  }
  const entries = parsed as BrokerDerivativePaperJournalEntry[];
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) {
    throw new TypeError("Derivative review cohorts received duplicate journal identities.");
  }
  return entries;
}

function cohortUnderlying(entry: BrokerDerivativePaperJournalEntry) {
  const draft = entry.position.draft;
  return draft.name === null ? draft.symbol : draft.name;
}

function cohortKey(entry: BrokerDerivativePaperJournalEntry) {
  const draft = entry.position.draft;
  return [
    draft.exchange,
    cohortUnderlying(entry),
    draft.expiry,
    draft.instrumentType
  ].join("\u0000");
}

export function calculateBrokerDerivativeReviewCohorts(
  entriesInput: readonly unknown[]
): BrokerDerivativeReviewCohort[] {
  const entries = requireValidatedEntries(entriesInput);
  const groups = new Map<string, BrokerDerivativePaperJournalEntry[]>();

  for (const entry of entries) {
    const key = cohortKey(entry);
    const existing = groups.get(key);
    if (existing) existing.push(entry);
    else groups.set(key, [entry]);
  }

  const cohorts = [...groups.values()].map(group => {
    const first = group[0];
    const draft = first.position.draft;
    let wins = 0;
    let losses = 0;
    let breakeven = 0;
    let totalNetScenario = 0;
    let totalNetR = 0;
    let bestNetR = Number.NEGATIVE_INFINITY;
    let worstNetR = Number.POSITIVE_INFINITY;
    let reviewedCount = 0;
    let longCount = 0;
    let shortCount = 0;

    for (const entry of group) {
      const outcome = classifyBrokerDerivativeReviewOutcome(
        entry.position.netResultAfterPlanCosts
      );
      if (outcome === "win") wins += 1;
      else if (outcome === "loss") losses += 1;
      else breakeven += 1;

      const risk = calculateBrokerDerivativeRiskNormalizedEntry(entry);
      totalNetScenario += entry.position.netResultAfterPlanCosts;
      totalNetR += risk.netR;
      bestNetR = Math.max(bestNetR, risk.netR);
      worstNetR = Math.min(worstNetR, risk.netR);
      if (entry.notes.length > 0) reviewedCount += 1;
      if (entry.position.draft.direction === "long") longCount += 1;
      else shortCount += 1;
    }

    const values = [
      totalNetScenario,
      totalNetR,
      bestNetR,
      worstNetR
    ];
    if (!values.every(Number.isFinite)) {
      throw new RangeError("Derivative review cohort aggregate is outside supported bounds.");
    }

    return Object.freeze({
      exchange: draft.exchange,
      underlying: cohortUnderlying(first),
      expiry: draft.expiry,
      instrumentType: draft.instrumentType,
      count: group.length,
      wins,
      losses,
      breakeven,
      winRate: wins / group.length,
      totalNetScenario,
      averageNetScenario: totalNetScenario / group.length,
      averageNetR: totalNetR / group.length,
      bestNetR,
      worstNetR,
      reviewedCount,
      reviewCoverage: reviewedCount / group.length,
      longCount,
      shortCount
    });
  });

  return cohorts.sort((left, right) =>
    right.count - left.count ||
    right.totalNetScenario - left.totalNetScenario ||
    left.exchange.localeCompare(right.exchange) ||
    left.underlying.localeCompare(right.underlying) ||
    left.expiry.localeCompare(right.expiry) ||
    left.instrumentType.localeCompare(right.instrumentType)
  );
}
