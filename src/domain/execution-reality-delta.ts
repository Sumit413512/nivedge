import type { OrderSide } from "./execution";

export const executionRealityDeltaCalculationVersion = "erd-0.1.0" as const;

export interface ExecutionRealityDeltaInput {
  side: OrderSide;
  referencePrice: number;
  referenceAt: string;
  submittedAt: string;
  acknowledgedAt?: string;
  firstFillAt?: string;
  intendedQuantity: number;
  filledQuantity: number;
  weightedAverageFillPrice?: number;
  modeledCost?: number;
  realizedCost?: number;
}

export interface ExecutionRealityDeltaResult {
  calculationVersion: typeof executionRealityDeltaCalculationVersion;
  referenceToSubmitMs: number;
  submitToAcknowledgeMs: number | null;
  acknowledgeToFirstFillMs: number | null;
  fillRatio: number;
  quantityDelta: number;
  absolutePriceSlippage: number | null;
  adverseSlippageBps: number | null;
  costDelta: number | null;
}

function requirePositive(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new TypeError(`${name} must be a finite value greater than zero.`);
  return value;
}

function timestampMs(value: string, name: string): number {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw new TypeError(`${name} must be a valid timestamp.`);
  return parsed;
}

function elapsed(start: string, end: string | undefined, label: string): number | null {
  if (!end) return null;
  const delta = timestampMs(end, `${label}.end`) - timestampMs(start, `${label}.start`);
  if (delta < 0) throw new TypeError(`${label} cannot be negative.`);
  return delta;
}

/**
 * Computes execution-quality deltas from supplied evidence only. It does not
 * fetch market data, infer missing fills, or convert paper/simulation records
 * into broker evidence.
 */
export function computeExecutionRealityDelta(input: ExecutionRealityDeltaInput): ExecutionRealityDeltaResult {
  const referencePrice = requirePositive(input.referencePrice, "referencePrice");
  const intendedQuantity = requirePositive(input.intendedQuantity, "intendedQuantity");
  if (!Number.isFinite(input.filledQuantity) || input.filledQuantity < 0 || input.filledQuantity > intendedQuantity) {
    throw new TypeError("filledQuantity must be finite and between zero and intendedQuantity.");
  }

  const referenceToSubmitMs = elapsed(input.referenceAt, input.submittedAt, "referenceToSubmit");
  if (referenceToSubmitMs === null) throw new TypeError("submittedAt is required.");
  const submitToAcknowledgeMs = elapsed(input.submittedAt, input.acknowledgedAt, "submitToAcknowledge");
  const acknowledgeToFirstFillMs = input.acknowledgedAt
    ? elapsed(input.acknowledgedAt, input.firstFillAt, "acknowledgeToFirstFill")
    : null;

  let absolutePriceSlippage: number | null = null;
  let adverseSlippageBps: number | null = null;
  if (input.weightedAverageFillPrice !== undefined) {
    if (input.filledQuantity <= 0) throw new TypeError("A fill price cannot exist when filledQuantity is zero.");
    const fillPrice = requirePositive(input.weightedAverageFillPrice, "weightedAverageFillPrice");
    absolutePriceSlippage = Math.abs(fillPrice - referencePrice);
    const adversePriceDelta = input.side === "buy" ? fillPrice - referencePrice : referencePrice - fillPrice;
    adverseSlippageBps = (adversePriceDelta / referencePrice) * 10_000;
  }

  let costDelta: number | null = null;
  if (input.modeledCost !== undefined || input.realizedCost !== undefined) {
    if (!Number.isFinite(input.modeledCost) || !Number.isFinite(input.realizedCost)) {
      throw new TypeError("modeledCost and realizedCost must both be supplied as finite values to compute costDelta.");
    }
    costDelta = input.realizedCost! - input.modeledCost!;
  }

  return {
    calculationVersion: executionRealityDeltaCalculationVersion,
    referenceToSubmitMs,
    submitToAcknowledgeMs,
    acknowledgeToFirstFillMs,
    fillRatio: input.filledQuantity / intendedQuantity,
    quantityDelta: input.filledQuantity - intendedQuantity,
    absolutePriceSlippage,
    adverseSlippageBps,
    costDelta
  };
}
