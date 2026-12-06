import type { FxSnapshot } from "./fx-reference";
import {
  fxPairCatalog,
  fxPairDefinition,
  type FxPairCode,
  type FxPairCurrency,
  type FxPairDefinition
} from "./fx-pair-catalog";

export {
  fxPairCatalog,
  fxPairDefinition,
  readFxPairCode
} from "./fx-pair-catalog";
export type {
  FxPairCode,
  FxPairCurrency,
  FxPairDefinition
} from "./fx-pair-catalog";

export interface FxPairReference {
  readonly pair: FxPairDefinition;
  readonly rate: number;
  readonly date: string;
}

export interface FxPaperRiskInput {
  readonly pair: FxPairDefinition;
  readonly units: number;
  readonly stopPips: number;
  readonly targetPips: number;
  readonly estimatedSpreadPips: number;
}

export interface FxPaperRiskResult {
  readonly pipValueQuote: number;
  readonly spreadCostQuote: number;
  readonly stopRiskQuote: number;
  readonly targetRewardQuote: number;
  readonly rewardRiskRatio: number;
}

function rowForCurrency(
  snapshot: FxSnapshot,
  currency: FxPairCurrency
): { readonly rate: number; readonly date: string } | null {
  if (currency === "EUR") return null;
  const row = snapshot.rows.find((item) => item.currency === currency);
  return row ? { rate: row.rate, date: row.date } : null;
}

/**
 * Derives a cross from same-date ECB EUR-base reference rates only.
 * This is an informational reference, never an executable bid/ask quote.
 */
export function deriveFxPairReference(
  snapshot: FxSnapshot,
  code: FxPairCode
): FxPairReference | null {
  const pair = fxPairDefinition(code);

  if (pair.base === "EUR") {
    const quote = rowForCurrency(snapshot, pair.quote);
    return quote
      ? Object.freeze({ pair, rate: quote.rate, date: quote.date })
      : null;
  }

  if (pair.quote === "EUR") {
    const base = rowForCurrency(snapshot, pair.base);
    return base
      ? Object.freeze({ pair, rate: 1 / base.rate, date: base.date })
      : null;
  }

  const base = rowForCurrency(snapshot, pair.base);
  const quote = rowForCurrency(snapshot, pair.quote);
  if (!base || !quote || base.date !== quote.date) return null;

  const rate = quote.rate / base.rate;
  if (!Number.isFinite(rate) || rate <= 0) return null;

  return Object.freeze({ pair, rate, date: base.date });
}

export function deriveInrPerCurrency(
  snapshot: FxSnapshot,
  currency: FxPairCurrency,
  date: string
): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (currency === "INR") return 1;

  const inr = rowForCurrency(snapshot, "INR");
  if (!inr || inr.date !== date) return null;

  if (currency === "EUR") return inr.rate;

  const currencyRow = rowForCurrency(snapshot, currency);
  if (!currencyRow || currencyRow.date !== date) return null;

  const value = inr.rate / currencyRow.rate;
  return Number.isFinite(value) && value > 0 ? value : null;
}

function finitePositive(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(name + " must be a finite number greater than zero.");
  }
  return value;
}

function finiteNonNegative(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError(name + " must be a finite number greater than or equal to zero.");
  }
  return value;
}

/**
 * Paper-only planning math. Spread is user-entered in pips and applied once
 * as an estimated round-trip friction. No fill, slippage or broker state is inferred.
 */
export function calculateFxPaperRisk(input: FxPaperRiskInput): FxPaperRiskResult {
  const units = finitePositive(input.units, "units");
  const stopPips = finitePositive(input.stopPips, "stopPips");
  const targetPips = finitePositive(input.targetPips, "targetPips");
  const estimatedSpreadPips = finiteNonNegative(
    input.estimatedSpreadPips,
    "estimatedSpreadPips"
  );

  const pipValueQuote = units * input.pair.pipSize;
  const spreadCostQuote = pipValueQuote * estimatedSpreadPips;
  const stopRiskQuote = pipValueQuote * stopPips + spreadCostQuote;
  const targetRewardQuote = pipValueQuote * targetPips - spreadCostQuote;
  const rewardRiskRatio = targetRewardQuote / stopRiskQuote;

  return Object.freeze({
    pipValueQuote,
    spreadCostQuote,
    stopRiskQuote,
    targetRewardQuote,
    rewardRiskRatio
  });
}
