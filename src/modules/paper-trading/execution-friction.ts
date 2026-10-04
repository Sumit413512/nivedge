import {
  orderSides,
  type OrderSide
} from "../../domain/execution";
import type {
  PaperExecutionFrictionEvidence
} from "../../domain/paper-follow";
import { requireNonEmptyText } from "../../domain/validation";

export const paperExecutionPhases = ["entry", "exit"] as const;
export type PaperExecutionPhase =
  (typeof paperExecutionPhases)[number];

export interface PaperExecutionFrictionPolicy {
  /**
   * Versioned/configuration identity for audit and reproducibility.
   */
  readonly policyReference: string;
  /**
   * Adverse simulated price movement applied to entry fills.
   * 100 bps = 1%.
   */
  readonly entrySlippageBps: number;
  /**
   * Adverse simulated price movement applied to exit fills.
   * 100 bps = 1%.
   */
  readonly exitSlippageBps: number;
  /**
   * Explicit simulated fixed charge per order in the quote currency.
   * This is a policy assumption, not a broker/statutory fee claim.
   */
  readonly fixedChargePerOrder: number;
  /**
   * Explicit simulated charge on fill turnover.
   * 100 bps = 1%.
   */
  readonly turnoverChargeBps: number;
  /**
   * Human-readable assumptions explaining what the policy represents.
   */
  readonly assumptions: readonly string[];
}

export interface PaperExecutionFrictionInput {
  readonly phase: PaperExecutionPhase;
  readonly side: OrderSide;
  readonly quantity: number;
  readonly observedPrice: number;
  /**
   * Optional user-provided order limit. Adverse simulated slippage is capped
   * so a paper fill never violates the limit.
   */
  readonly priceLimit?: number;
}

export interface PaperExecutionFrictionResult {
  readonly policyReference: string;
  readonly phase: PaperExecutionPhase;
  readonly side: OrderSide;
  readonly quantity: number;
  readonly observedPrice: number;
  readonly slippageBps: number;
  readonly effectiveSlippageBps: number;
  readonly priceLimit?: number;
  readonly simulatedPrice: number;
  readonly turnover: number;
  readonly slippageCost: number;
  readonly fixedCharge: number;
  readonly turnoverChargeBps: number;
  readonly turnoverCharge: number;
  readonly totalCharges: number;
  readonly totalFriction: number;
  readonly assumptions: readonly string[];
}

function requireNonNegativeFinite(
  value: number,
  name: string
): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError(
      `${name} must be a finite number greater than or equal to zero.`
    );
  }
  return value;
}

function requireBasisPoints(
  value: number,
  name: string
): number {
  const normalized = requireNonNegativeFinite(value, name);
  if (normalized >= 10_000) {
    throw new TypeError(
      `${name} must be less than 10000 basis points.`
    );
  }
  return normalized;
}

function requirePositiveFinite(
  value: number,
  name: string
): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(
      `${name} must be a finite number greater than zero.`
    );
  }
  return value;
}

function requirePositiveSafeInteger(
  value: number,
  name: string
): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      `${name} must be a positive safe integer.`
    );
  }
  return value;
}

function requirePhase(
  value: PaperExecutionPhase
): PaperExecutionPhase {
  if (
    !(paperExecutionPhases as readonly string[]).includes(value)
  ) {
    throw new TypeError("phase is not supported.");
  }
  return value;
}

function requireSide(value: OrderSide): OrderSide {
  if (!(orderSides as readonly string[]).includes(value)) {
    throw new TypeError("side is not supported.");
  }
  return value;
}

function normalizeAssumptions(
  assumptions: readonly string[]
): readonly string[] {
  if (!Array.isArray(assumptions) || assumptions.length === 0) {
    throw new TypeError(
      "assumptions must contain at least one explicit policy assumption."
    );
  }

  const normalized = assumptions.map((assumption, index) =>
    requireNonEmptyText(
      assumption,
      `assumptions[${index}]`
    )
  );

  return Object.freeze([...new Set(normalized)]);
}

function requireFiniteResult(
  value: number,
  name: string
): number {
  if (!Number.isFinite(value)) {
    throw new TypeError(
      `${name} overflowed the supported numeric range.`
    );
  }
  return value;
}

export function createPaperExecutionFrictionPolicy(
  input: PaperExecutionFrictionPolicy
): PaperExecutionFrictionPolicy {
  return Object.freeze({
    policyReference: requireNonEmptyText(
      input.policyReference,
      "policyReference"
    ),
    entrySlippageBps: requireBasisPoints(
      input.entrySlippageBps,
      "entrySlippageBps"
    ),
    exitSlippageBps: requireBasisPoints(
      input.exitSlippageBps,
      "exitSlippageBps"
    ),
    fixedChargePerOrder: requireNonNegativeFinite(
      input.fixedChargePerOrder,
      "fixedChargePerOrder"
    ),
    turnoverChargeBps: requireBasisPoints(
      input.turnoverChargeBps,
      "turnoverChargeBps"
    ),
    assumptions: normalizeAssumptions(input.assumptions)
  });
}

export function calculatePaperExecutionFriction(
  input: PaperExecutionFrictionInput,
  policyInput: PaperExecutionFrictionPolicy
): PaperExecutionFrictionResult {
  const policy = createPaperExecutionFrictionPolicy(policyInput);
  const phase = requirePhase(input.phase);
  const side = requireSide(input.side);
  const quantity = requirePositiveSafeInteger(
    input.quantity,
    "quantity"
  );
  const observedPrice = requirePositiveFinite(
    input.observedPrice,
    "observedPrice"
  );
  const slippageBps =
    phase === "entry"
      ? policy.entrySlippageBps
      : policy.exitSlippageBps;
  const slippageFraction = slippageBps / 10_000;
  const priceLimit =
    input.priceLimit === undefined
      ? undefined
      : requirePositiveFinite(
          input.priceLimit,
          "priceLimit"
        );

  if (
    priceLimit !== undefined &&
    ((side === "buy" && observedPrice > priceLimit) ||
      (side === "sell" && observedPrice < priceLimit))
  ) {
    throw new TypeError(
      "observedPrice does not satisfy the supplied priceLimit."
    );
  }

  const adversePrice =
    side === "buy"
      ? observedPrice * (1 + slippageFraction)
      : observedPrice * (1 - slippageFraction);

  const boundedPrice =
    priceLimit === undefined
      ? adversePrice
      : side === "buy"
        ? Math.min(adversePrice, priceLimit)
        : Math.max(adversePrice, priceLimit);

  const simulatedPrice = requirePositiveFinite(
    boundedPrice,
    "simulatedPrice"
  );
  const effectiveSlippageBps =
    (Math.abs(simulatedPrice - observedPrice) /
      observedPrice) *
    10_000;
  const turnover = requireFiniteResult(
    simulatedPrice * quantity,
    "turnover"
  );
  const slippageCost = requireFiniteResult(
    Math.abs(simulatedPrice - observedPrice) * quantity,
    "slippageCost"
  );
  const fixedCharge = policy.fixedChargePerOrder;
  const turnoverCharge = requireFiniteResult(
    turnover * (policy.turnoverChargeBps / 10_000),
    "turnoverCharge"
  );
  const totalCharges = requireFiniteResult(
    fixedCharge + turnoverCharge,
    "totalCharges"
  );
  const totalFriction = requireFiniteResult(
    slippageCost + totalCharges,
    "totalFriction"
  );

  return Object.freeze({
    policyReference: policy.policyReference,
    phase,
    side,
    quantity,
    observedPrice,
    slippageBps,
    effectiveSlippageBps,
    ...(priceLimit === undefined ? {} : { priceLimit }),
    simulatedPrice,
    turnover,
    slippageCost,
    fixedCharge,
    turnoverChargeBps: policy.turnoverChargeBps,
    turnoverCharge,
    totalCharges,
    totalFriction,
    assumptions: policy.assumptions
  });
}


export function createPaperExecutionFrictionEvidence(
  input: PaperExecutionFrictionInput,
  policyInput: PaperExecutionFrictionPolicy
): PaperExecutionFrictionEvidence {
  const result = calculatePaperExecutionFriction(
    input,
    policyInput
  );

  return Object.freeze({
    policyReference: result.policyReference,
    phase: result.phase,
    side: result.side,
    observedPrice: result.observedPrice,
    configuredSlippageBps: result.slippageBps,
    effectiveSlippageBps:
      result.effectiveSlippageBps,
    ...(result.priceLimit === undefined
      ? {}
      : { priceLimit: result.priceLimit }),
    simulatedPrice: result.simulatedPrice,
    turnover: result.turnover,
    slippageCost: result.slippageCost,
    fixedSimulatedCharge: result.fixedCharge,
    turnoverChargeBps: result.turnoverChargeBps,
    turnoverSimulatedCharge: result.turnoverCharge,
    totalSimulatedCharges: result.totalCharges,
    totalExecutionFriction: result.totalFriction,
    assumptions: result.assumptions
  });
}
