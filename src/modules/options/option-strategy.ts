export type OptionStrategyAction = "buy" | "sell";
export type OptionStrategySide = "call" | "put";

export interface OptionStrategyLeg {
  readonly action: OptionStrategyAction;
  readonly side: OptionStrategySide;
  readonly strike: number;
  readonly premium: number;
  readonly quantity: number;
}

export interface OptionStrategyAnalysis {
  readonly legs: readonly OptionStrategyLeg[];
  /**
   * Positive = net credit received at entry. Negative = net debit paid.
   */
  readonly netPremium: number;
  readonly maxProfit: number | null;
  readonly maxLoss: number | null;
  readonly maxProfitUnbounded: boolean;
  readonly maxLossUnbounded: boolean;
  readonly breakEvens: readonly number[];
  readonly payoffPoints: readonly {
    readonly underlyingPrice: number;
    readonly pnl: number;
  }[];
}

const EPSILON = 1e-8;
const MAX_LEGS = 8;
const MAX_QUANTITY = 1_000_000;

function finiteNonNegative(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError(name + " must be a finite number greater than or equal to zero.");
  }
  return value;
}

function finitePositive(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(name + " must be a finite number greater than zero.");
  }
  return value;
}

function safeQuantity(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_QUANTITY) {
    throw new TypeError("leg.quantity must be a positive safe integer within the strategy limit.");
  }
  return value;
}

export function normalizeOptionStrategyLeg(input: OptionStrategyLeg): OptionStrategyLeg {
  if (input.action !== "buy" && input.action !== "sell") {
    throw new TypeError("leg.action must be buy or sell.");
  }
  if (input.side !== "call" && input.side !== "put") {
    throw new TypeError("leg.side must be call or put.");
  }
  return Object.freeze({
    action: input.action,
    side: input.side,
    strike: finitePositive(input.strike, "leg.strike"),
    premium: finiteNonNegative(input.premium, "leg.premium"),
    quantity: safeQuantity(input.quantity)
  });
}

function legSign(leg: OptionStrategyLeg): 1 | -1 {
  return leg.action === "buy" ? 1 : -1;
}

function intrinsicValue(
  side: OptionStrategySide,
  underlyingPrice: number,
  strike: number
): number {
  return side === "call"
    ? Math.max(0, underlyingPrice - strike)
    : Math.max(0, strike - underlyingPrice);
}

/**
 * Expiry P&L calculated only from the supplied manual premiums and contract units.
 * This function does not read market data, fees, margin or broker state.
 */
export function calculateOptionStrategyPayoff(
  legs: readonly OptionStrategyLeg[],
  underlyingPrice: number
): number {
  const spot = finiteNonNegative(underlyingPrice, "underlyingPrice");
  if (!Array.isArray(legs) || legs.length < 1 || legs.length > MAX_LEGS) {
    throw new TypeError("strategy legs must contain between 1 and 8 legs.");
  }
  return legs
    .map(normalizeOptionStrategyLeg)
    .reduce((total, leg) => {
      const intrinsic = intrinsicValue(leg.side, spot, leg.strike);
      return total + legSign(leg) * (intrinsic - leg.premium) * leg.quantity;
    }, 0);
}

function roundBoundary(value: number): number {
  return Math.abs(value) < EPSILON ? 0 : Number(value.toFixed(8));
}

function uniqueSorted(values: readonly number[]): number[] {
  return [...new Set(values.map(roundBoundary))].sort((a, b) => a - b);
}

function findBreakEvens(
  legs: readonly OptionStrategyLeg[],
  points: readonly { readonly underlyingPrice: number; readonly pnl: number }[],
  tailSlope: number
): readonly number[] {
  const roots: number[] = [];

  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    if (Math.abs(current.pnl) <= EPSILON) roots.push(current.underlyingPrice);

    const next = points[index + 1];
    if (!next) continue;
    if (current.pnl * next.pnl < 0) {
      const width = next.underlyingPrice - current.underlyingPrice;
      const root = current.underlyingPrice +
        ((0 - current.pnl) * width) / (next.pnl - current.pnl);
      if (root >= current.underlyingPrice - EPSILON && root <= next.underlyingPrice + EPSILON) {
        roots.push(root);
      }
    }
  }

  const tail = points.at(-1);
  if (tail && Math.abs(tailSlope) > EPSILON) {
    const root = tail.underlyingPrice - tail.pnl / tailSlope;
    if (root > tail.underlyingPrice + EPSILON) roots.push(root);
  }

  return Object.freeze(uniqueSorted(roots));
}

export function analyzeOptionStrategy(
  inputs: readonly OptionStrategyLeg[]
): OptionStrategyAnalysis {
  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > MAX_LEGS) {
    throw new TypeError("strategy legs must contain between 1 and 8 legs.");
  }

  const legs = Object.freeze(inputs.map(normalizeOptionStrategyLeg));
  const netPremium = legs.reduce(
    (total, leg) =>
      total + (leg.action === "sell" ? leg.premium : -leg.premium) * leg.quantity,
    0
  );

  const breakpoints = uniqueSorted([0, ...legs.map((leg) => leg.strike)]);
  const payoffPoints = Object.freeze(
    breakpoints.map((underlyingPrice) =>
      Object.freeze({
        underlyingPrice,
        pnl: roundBoundary(calculateOptionStrategyPayoff(legs, underlyingPrice))
      })
    )
  );

  // Above the highest strike only calls continue changing value.
  const tailSlope = legs.reduce(
    (total, leg) =>
      total + (leg.side === "call" ? legSign(leg) * leg.quantity : 0),
    0
  );
  const maxProfitUnbounded = tailSlope > EPSILON;
  const maxLossUnbounded = tailSlope < -EPSILON;

  const finitePnls = payoffPoints.map((point) => point.pnl);
  const bestFinite = Math.max(...finitePnls);
  const worstFinite = Math.min(...finitePnls);

  const maxProfit = maxProfitUnbounded ? null : roundBoundary(Math.max(0, bestFinite));
  const maxLoss = maxLossUnbounded ? null : roundBoundary(Math.max(0, -worstFinite));

  return Object.freeze({
    legs,
    netPremium: roundBoundary(netPremium),
    maxProfit,
    maxLoss,
    maxProfitUnbounded,
    maxLossUnbounded,
    breakEvens: findBreakEvens(legs, payoffPoints, tailSlope),
    payoffPoints
  });
}
