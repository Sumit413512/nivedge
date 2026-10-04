import {
  createMarketDataFreshnessPolicy,
  sameCanonicalInstrumentRef,
  validateFreshMarketQuotePermit,
  type FreshMarketQuotePermit,
  type MarketDataFreshnessPolicy
} from "../../domain/market-data";
import {
  createPaperFillEvidence,
  validatePaperFollowRequest,
  type PaperFillEvidence,
  type PaperFollowRequest
} from "../../domain/paper-follow";
import {
  iso8601TimestampMs,
  requireNonEmptyText
} from "../../domain/validation";
import {
  createPaperExecutionFrictionEvidence,
  createPaperExecutionFrictionPolicy,
  type PaperExecutionFrictionPolicy
} from "./execution-friction";

export interface PaperFillDecisionPolicy {
  readonly methodologyVersion: string;
  readonly freshnessPolicy: MarketDataFreshnessPolicy;
  readonly executionFrictionPolicy?: PaperExecutionFrictionPolicy;
}

export type PaperFillPriceSource = "ask" | "bid";

export type PaperFillWaitingReason =
  | "buy_ask_unavailable"
  | "sell_bid_unavailable"
  | "limit_not_reached";

export type PaperFillUnsupportedReason =
  | "stop_order_requires_trigger_state"
  | "ioc_requires_order_lifecycle";

export interface PaperFillDecisionFilled {
  readonly status: "filled";
  readonly evidence: PaperFillEvidence;
  readonly priceSource: PaperFillPriceSource;
  readonly freshnessPolicyReference: string;
}

export interface PaperFillDecisionWaiting {
  readonly status: "waiting";
  readonly reason: PaperFillWaitingReason;
  readonly freshnessPolicyReference: string;
  readonly sourceReference: string;
  readonly evaluatedAt: string;
}

export interface PaperFillDecisionUnsupported {
  readonly status: "unsupported";
  readonly reason: PaperFillUnsupportedReason;
}

export type PaperFillDecision =
  | PaperFillDecisionFilled
  | PaperFillDecisionWaiting
  | PaperFillDecisionUnsupported;

export function createPaperFillDecisionPolicy(
  input: PaperFillDecisionPolicy
): PaperFillDecisionPolicy {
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

function requireQuoteInsideRequestWindow(
  request: PaperFollowRequest,
  permit: FreshMarketQuotePermit
): void {
  const createdAtMs = iso8601TimestampMs(
    request.createdAt,
    "request.createdAt"
  );
  const expiresAtMs = iso8601TimestampMs(
    request.expiresAt,
    "request.expiresAt"
  );
  const observedAtMs = iso8601TimestampMs(
    permit.quote.observedAt,
    "quote.observedAt"
  );
  const fillAt = laterTimestamp(
    permit.quote.receivedAt,
    permit.evaluatedAt
  );
  const fillAtMs = iso8601TimestampMs(
    fillAt,
    "simulatedFillTimestamp"
  );

  if (
    observedAtMs < createdAtMs ||
    observedAtMs >= expiresAtMs
  ) {
    throw new TypeError(
      "Paper fill quote observation must occur inside the paper follow request window."
    );
  }

  if (fillAtMs < createdAtMs || fillAtMs >= expiresAtMs) {
    throw new TypeError(
      "Paper fill evaluation must occur inside the paper follow request window."
    );
  }
}

function waiting(
  reason: PaperFillWaitingReason,
  permit: FreshMarketQuotePermit
): PaperFillDecisionWaiting {
  return {
    status: "waiting",
    reason,
    freshnessPolicyReference: permit.policyReference,
    sourceReference: permit.quote.sourceReference,
    evaluatedAt: permit.evaluatedAt
  };
}

export function evaluatePaperEntryFill(
  requestInput: PaperFollowRequest,
  permitInput: FreshMarketQuotePermit,
  policyInput: PaperFillDecisionPolicy
): PaperFillDecision {
  const request = validatePaperFollowRequest(requestInput);
  const policy = createPaperFillDecisionPolicy(policyInput);

  if (request.status !== "awaiting_market_data") {
    throw new TypeError(
      "Paper entry fill evaluation requires paper follow status=awaiting_market_data."
    );
  }

  const permit = validateFreshMarketQuotePermit(
    permitInput,
    policy.freshnessPolicy
  );

  if (
    !sameCanonicalInstrumentRef(
      request.orderDraft.instrument,
      permit.quote.instrument
    )
  ) {
    throw new TypeError(
      "Paper fill quote instrument must match the paper follow order instrument."
    );
  }

  requireQuoteInsideRequestWindow(request, permit);

  if (request.orderDraft.validity === "ioc") {
    return {
      status: "unsupported",
      reason: "ioc_requires_order_lifecycle"
    };
  }

  if (
    request.orderDraft.orderType === "stop_market" ||
    request.orderDraft.orderType === "stop_limit"
  ) {
    return {
      status: "unsupported",
      reason: "stop_order_requires_trigger_state"
    };
  }

  const sidePrice =
    request.orderDraft.side === "buy"
      ? permit.quote.ask
      : permit.quote.bid;
  const priceSource: PaperFillPriceSource =
    request.orderDraft.side === "buy" ? "ask" : "bid";

  if (sidePrice === null) {
    return waiting(
      request.orderDraft.side === "buy"
        ? "buy_ask_unavailable"
        : "sell_bid_unavailable",
      permit
    );
  }

  if (request.orderDraft.orderType === "limit") {
    const limitPrice = request.orderDraft.limitPrice;
    if (limitPrice === undefined) {
      throw new TypeError(
        "Validated limit paper order is missing limitPrice."
      );
    }

    const reached =
      request.orderDraft.side === "buy"
        ? sidePrice <= limitPrice
        : sidePrice >= limitPrice;

    if (!reached) {
      return waiting("limit_not_reached", permit);
    }
  }

  const executionFriction =
    policy.executionFrictionPolicy === undefined
      ? undefined
      : createPaperExecutionFrictionEvidence(
          {
            phase: "entry",
            side: request.orderDraft.side,
            quantity: request.orderDraft.quantity,
            observedPrice: sidePrice,
            ...(request.orderDraft.orderType === "limit"
              ? {
                  priceLimit:
                    request.orderDraft.limitPrice
                }
              : {})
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
    paperFollowRequestId: request.id,
    executionMode: "paper",
    methodologyVersion: policy.methodologyVersion,
    marketDataSourceReference: permit.quote.sourceReference,
    referenceTimestamp: permit.quote.observedAt,
    simulatedFillTimestamp,
    simulatedFillPrice,
    quantity: request.orderDraft.quantity,
    assumptions: [
      "Paper-only simulated fill; no broker order was submitted.",
      "Buy fills use the observed ask; sell fills use the observed bid.",
      "Full paper quantity is assumed fillable at the observed top-of-book price because quote depth/size is not modeled in v0.1.",
      `Market-data freshness policy: ${permit.policyReference}.`,
      request.orderDraft.orderType === "limit"
        ? "Limit fill requires the observed top-of-book price to satisfy the order limit."
        : "Market paper fill uses the observed top-of-book price.",
      ...(executionFriction === undefined
        ? []
        : [
            `Paper execution friction policy: ${executionFriction.policyReference}.`,
            "Simulated fill price includes adverse slippage; structured simulated charges are recorded separately and do not claim a broker/statutory fee schedule."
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
    freshnessPolicyReference: permit.policyReference
  };
}
