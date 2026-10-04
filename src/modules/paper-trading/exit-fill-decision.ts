import {
  createMarketDataFreshnessPolicy,
  sameCanonicalInstrumentRef,
  validateFreshMarketQuotePermit,
  type FreshMarketQuotePermit,
  type MarketDataFreshnessPolicy
} from "../../domain/market-data";
import {
  createPaperFillEvidence,
  type PaperFillEvidence
} from "../../domain/paper-follow";
import {
  paperExitReasons,
  validatePaperPositionSnapshot,
  type PaperExitReason,
  type PaperPosition
} from "../../domain/paper-trading";
import {
  iso8601TimestampMs,
  requireNonEmptyText
} from "../../domain/validation";
import {
  createPaperExecutionFrictionEvidence,
  createPaperExecutionFrictionPolicy,
  type PaperExecutionFrictionPolicy
} from "./execution-friction";

export interface PaperExitFillDecisionPolicy {
  readonly methodologyVersion: string;
  readonly freshnessPolicy: MarketDataFreshnessPolicy;
  readonly executionFrictionPolicy?: PaperExecutionFrictionPolicy;
}

export type PaperExitFillPriceSource = "bid" | "ask";

export type PaperExitWaitingReason =
  | "long_bid_unavailable"
  | "short_ask_unavailable"
  | "stop_loss_not_reached"
  | "target_not_reached";

export type PaperExitUnsupportedReason =
  | "target_not_configured";

export interface PaperExitFillDecisionFilled {
  readonly status: "filled";
  readonly evidence: PaperFillEvidence;
  readonly priceSource: PaperExitFillPriceSource;
  readonly exitReason: PaperExitReason;
  readonly freshnessPolicyReference: string;
}

export interface PaperExitFillDecisionWaiting {
  readonly status: "waiting";
  readonly reason: PaperExitWaitingReason;
  readonly exitReason: PaperExitReason;
  readonly freshnessPolicyReference: string;
  readonly sourceReference: string;
  readonly evaluatedAt: string;
}

export interface PaperExitFillDecisionUnsupported {
  readonly status: "unsupported";
  readonly reason: PaperExitUnsupportedReason;
  readonly exitReason: PaperExitReason;
}

export type PaperExitFillDecision =
  | PaperExitFillDecisionFilled
  | PaperExitFillDecisionWaiting
  | PaperExitFillDecisionUnsupported;

export function createPaperExitFillDecisionPolicy(
  input: PaperExitFillDecisionPolicy
): PaperExitFillDecisionPolicy {
  return {
    methodologyVersion: requireNonEmptyText(
      input.methodologyVersion,
      "methodologyVersion"
    ),
    freshnessPolicy: createMarketDataFreshnessPolicy(
      input.freshnessPolicy
    ),
    ...(input.executionFrictionPolicy === undefined
      ? {}
      : {
          executionFrictionPolicy:
            createPaperExecutionFrictionPolicy(
              input.executionFrictionPolicy
            )
        })
  };
}

function laterTimestamp(
  left: string,
  right: string
): string {
  return iso8601TimestampMs(left, "leftTimestamp") >=
    iso8601TimestampMs(right, "rightTimestamp")
    ? left
    : right;
}

function waiting(
  reason: PaperExitWaitingReason,
  exitReason: PaperExitReason,
  permit: FreshMarketQuotePermit
): PaperExitFillDecisionWaiting {
  return {
    status: "waiting",
    reason,
    exitReason,
    freshnessPolicyReference: permit.policyReference,
    sourceReference: permit.quote.sourceReference,
    evaluatedAt: permit.evaluatedAt
  };
}

function requireQuoteAfterOpen(
  position: PaperPosition,
  permit: FreshMarketQuotePermit
): void {
  const openedAtMs = iso8601TimestampMs(
    position.openedAt,
    "position.openedAt"
  );
  const observedAtMs = iso8601TimestampMs(
    permit.quote.observedAt,
    "quote.observedAt"
  );
  const fillAtMs = iso8601TimestampMs(
    laterTimestamp(
      permit.quote.receivedAt,
      permit.evaluatedAt
    ),
    "simulatedFillTimestamp"
  );

  if (observedAtMs < openedAtMs) {
    throw new TypeError(
      "Paper exit quote observation cannot predate position.openedAt."
    );
  }

  if (fillAtMs < openedAtMs) {
    throw new TypeError(
      "Paper exit evaluation cannot predate position.openedAt."
    );
  }
}

export function validatePaperExitReason(
  value: PaperExitReason
): PaperExitReason {
  if (!(paperExitReasons as readonly string[]).includes(value)) {
    throw new TypeError("exitReason is not supported.");
  }
  return value;
}

function triggerSatisfied(
  position: PaperPosition,
  exitReason: PaperExitReason,
  lastPrice: number
): boolean {
  if (exitReason === "manual" || exitReason === "strategy_exit") {
    return true;
  }

  if (exitReason === "stop_loss") {
    return position.direction === "long"
      ? lastPrice <= position.stopLoss
      : lastPrice >= position.stopLoss;
  }

  if (position.target === null) return false;

  return position.direction === "long"
    ? lastPrice >= position.target
    : lastPrice <= position.target;
}

export function evaluatePaperExitFill(
  positionInput: PaperPosition,
  permitInput: FreshMarketQuotePermit,
  exitReason: PaperExitReason,
  policyInput: PaperExitFillDecisionPolicy
): PaperExitFillDecision {
  const position = validatePaperPositionSnapshot(
    positionInput
  );
  if (position.status !== "open") {
    throw new TypeError(
      "Paper exit fill evaluation requires an open paper position."
    );
  }

  const policy = createPaperExitFillDecisionPolicy(
    policyInput
  );
  const normalizedExitReason = validatePaperExitReason(
    exitReason
  );
  const permit = validateFreshMarketQuotePermit(
    permitInput,
    policy.freshnessPolicy
  );

  if (
    !sameCanonicalInstrumentRef(
      position.instrument,
      permit.quote.instrument
    )
  ) {
    throw new TypeError(
      "Paper exit quote instrument must match the open paper position."
    );
  }

  requireQuoteAfterOpen(position, permit);

  if (
    normalizedExitReason === "target" &&
    position.target === null
  ) {
    return {
      status: "unsupported",
      reason: "target_not_configured",
      exitReason: normalizedExitReason
    };
  }

  if (
    !triggerSatisfied(
      position,
      normalizedExitReason,
      permit.quote.lastPrice
    )
  ) {
    return waiting(
      normalizedExitReason === "stop_loss"
        ? "stop_loss_not_reached"
        : "target_not_reached",
      normalizedExitReason,
      permit
    );
  }

  const sidePrice =
    position.direction === "long"
      ? permit.quote.bid
      : permit.quote.ask;
  const priceSource: PaperExitFillPriceSource =
    position.direction === "long" ? "bid" : "ask";

  if (sidePrice === null) {
    return waiting(
      position.direction === "long"
        ? "long_bid_unavailable"
        : "short_ask_unavailable",
      normalizedExitReason,
      permit
    );
  }

  const exitSide =
    position.direction === "long" ? "sell" : "buy";
  const executionFriction =
    policy.executionFrictionPolicy === undefined
      ? undefined
      : createPaperExecutionFrictionEvidence(
          {
            phase: "exit",
            side: exitSide,
            quantity: position.quantity,
            observedPrice: sidePrice
          },
          policy.executionFrictionPolicy
        );
  const simulatedFillPrice =
    executionFriction?.simulatedPrice ?? sidePrice;

  const simulatedFillTimestamp = laterTimestamp(
    permit.quote.receivedAt,
    permit.evaluatedAt
  );

  const evidence = createPaperFillEvidence({
    paperFollowRequestId:
      position.paperFollowRequestId,
    executionMode: "paper",
    methodologyVersion: policy.methodologyVersion,
    marketDataSourceReference:
      permit.quote.sourceReference,
    referenceTimestamp: permit.quote.observedAt,
    simulatedFillTimestamp,
    simulatedFillPrice,
    quantity: position.quantity,
    assumptions: [
      "Paper-only simulated exit; no broker order was submitted.",
      "Long paper exits use the observed bid; short paper exits use the observed ask.",
      "Full paper quantity is assumed fillable at the observed top-of-book price because quote depth/size is not modeled in v0.1.",
      `Market-data freshness policy: ${permit.policyReference}.`,
      `Paper exit reason: ${normalizedExitReason}.`,
      normalizedExitReason === "stop_loss"
        ? "Stop-loss exit requires the fresh quote last price to reach or cross the configured stop loss."
        : normalizedExitReason === "target"
          ? "Target exit requires the fresh quote last price to reach or cross the configured target."
          : "Manual/strategy exit does not infer a stop-loss or target trigger.",
      ...(executionFriction === undefined
        ? []
        : [
            `Paper execution friction policy: ${executionFriction.policyReference}.`,
            "Simulated exit price includes adverse slippage; structured simulated charges are recorded separately and do not claim a broker/statutory fee schedule."
          ])
    ],
    ...(executionFriction === undefined
      ? {}
      : { executionFriction })
  });

  return {
    status: "filled",
    evidence,
    priceSource,
    exitReason: normalizedExitReason,
    freshnessPolicyReference:
      permit.policyReference
  };
}
