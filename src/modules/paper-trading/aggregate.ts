import {
  validatePaperFollowRequest,
  type PaperFollowRequest
} from "../../domain/paper-follow";
import {
  validatePaperPositionSnapshot,
  type PaperPosition
} from "../../domain/paper-trading";
import {
  samePaperSetupSnapshot
} from "../../domain/paper-setup-snapshot";

export interface ValidatedPaperTradingState {
  readonly request: PaperFollowRequest;
  readonly position: PaperPosition | null;
}

function directionForRequest(
  request: PaperFollowRequest
): "long" | "short" {
  return request.orderDraft.side === "buy" ? "long" : "short";
}

function sameInstrument(
  left: PaperFollowRequest["orderDraft"]["instrument"],
  right: PaperFollowRequest["orderDraft"]["instrument"]
): boolean {
  return (
    left.market === right.market &&
    left.symbol === right.symbol &&
    left.instrumentId === right.instrumentId &&
    left.brokerInstrumentId === right.brokerInstrumentId
  );
}

function sameOrderDraft(
  left: PaperFollowRequest["orderDraft"],
  right: PaperFollowRequest["orderDraft"]
): boolean {
  return (
    sameInstrument(left.instrument, right.instrument) &&
    left.side === right.side &&
    left.quantity === right.quantity &&
    left.orderType === right.orderType &&
    left.productType === right.productType &&
    left.validity === right.validity &&
    left.limitPrice === right.limitPrice &&
    left.triggerPrice === right.triggerPrice
  );
}

function sameStringArray(
  left: readonly string[],
  right: readonly string[]
): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function sameExecutionFriction(
  left: PaperPosition["entryEvidence"]["executionFriction"],
  right: PaperPosition["entryEvidence"]["executionFriction"]
): boolean {
  if (left === undefined || right === undefined) {
    return left === right;
  }

  return (
    left.policyReference === right.policyReference &&
    left.phase === right.phase &&
    left.side === right.side &&
    left.observedPrice === right.observedPrice &&
    left.configuredSlippageBps ===
      right.configuredSlippageBps &&
    left.effectiveSlippageBps ===
      right.effectiveSlippageBps &&
    left.priceLimit === right.priceLimit &&
    left.simulatedPrice === right.simulatedPrice &&
    left.turnover === right.turnover &&
    left.slippageCost === right.slippageCost &&
    left.fixedSimulatedCharge ===
      right.fixedSimulatedCharge &&
    left.turnoverChargeBps === right.turnoverChargeBps &&
    left.turnoverSimulatedCharge ===
      right.turnoverSimulatedCharge &&
    left.totalSimulatedCharges ===
      right.totalSimulatedCharges &&
    left.totalExecutionFriction ===
      right.totalExecutionFriction &&
    sameStringArray(left.assumptions, right.assumptions)
  );
}

function sameFillEvidence(
  left: PaperPosition["entryEvidence"],
  right: PaperPosition["entryEvidence"]
): boolean {
  return (
    left.paperFollowRequestId === right.paperFollowRequestId &&
    left.executionMode === right.executionMode &&
    left.methodologyVersion === right.methodologyVersion &&
    left.marketDataSourceReference ===
      right.marketDataSourceReference &&
    left.referenceTimestamp === right.referenceTimestamp &&
    left.simulatedFillTimestamp === right.simulatedFillTimestamp &&
    left.simulatedFillPrice === right.simulatedFillPrice &&
    left.quantity === right.quantity &&
    sameStringArray(left.assumptions, right.assumptions) &&
    sameExecutionFriction(
      left.executionFriction,
      right.executionFriction
    )
  );
}

function sameOpenPositionIdentity(
  left: PaperPosition,
  right: PaperPosition
): boolean {
  return (
    left.id === right.id &&
    left.paperFollowRequestId === right.paperFollowRequestId &&
    left.opportunityVersionId === right.opportunityVersionId &&
    left.instrument.market === right.instrument.market &&
    left.instrument.symbol === right.instrument.symbol &&
    left.instrument.instrumentId === right.instrument.instrumentId &&
    left.instrument.brokerInstrumentId ===
      right.instrument.brokerInstrumentId &&
    left.direction === right.direction &&
    left.quantity === right.quantity &&
    left.entryPrice === right.entryPrice &&
    left.openedAt === right.openedAt &&
    left.stopLoss === right.stopLoss &&
    left.target === right.target &&
    sameFillEvidence(left.entryEvidence, right.entryEvidence)
  );
}

function requireRequestIdentityStable(
  current: PaperFollowRequest,
  next: PaperFollowRequest
): void {
  if (
    current.id !== next.id ||
    current.userId !== next.userId ||
    current.opportunityVersionId !== next.opportunityVersionId ||
    current.createdAt !== next.createdAt ||
    current.expiresAt !== next.expiresAt ||
    !sameOrderDraft(current.orderDraft, next.orderDraft) ||
    !samePaperSetupSnapshot(
      current.setupSnapshot,
      next.setupSnapshot
    )
  ) {
    throw new TypeError(
      "Paper follow request identity/order fields are immutable after creation."
    );
  }
}

export function validatePaperTradingState(
  requestInput: PaperFollowRequest,
  positionInput: PaperPosition | null
): ValidatedPaperTradingState {
  const request = validatePaperFollowRequest(requestInput);
  const position =
    positionInput === null
      ? null
      : validatePaperPositionSnapshot(positionInput);

  if (position === null) {
    if (request.status === "active" || request.status === "completed") {
      throw new TypeError(
        "Active or completed paper follow requests require a paper position."
      );
    }
    return { request, position: null };
  }

  if (position.paperFollowRequestId !== request.id) {
    throw new TypeError(
      "Paper position paperFollowRequestId must match the request."
    );
  }
  if (position.opportunityVersionId !== request.opportunityVersionId) {
    throw new TypeError(
      "Paper position opportunityVersionId must match the request."
    );
  }
  if (position.quantity !== request.orderDraft.quantity) {
    throw new TypeError(
      "Paper position quantity must match the request."
    );
  }
  if (position.direction !== directionForRequest(request)) {
    throw new TypeError(
      "Paper position direction must match the request order side."
    );
  }
  if (!sameInstrument(position.instrument, request.orderDraft.instrument)) {
    throw new TypeError(
      "Paper position instrument must match the request instrument."
    );
  }

  if (request.status === "active" && position.status !== "open") {
    throw new TypeError(
      "An active paper follow request requires an open paper position."
    );
  }
  if (request.status === "completed" && position.status !== "closed") {
    throw new TypeError(
      "A completed paper follow request requires a closed paper position."
    );
  }
  if (
    request.status !== "active" &&
    request.status !== "completed"
  ) {
    throw new TypeError(
      "A paper position may exist only for active or completed requests."
    );
  }

  return { request, position };
}

export function validatePaperTradingCreate(
  next: ValidatedPaperTradingState
): void {
  if (next.request.status !== "draft" || next.position !== null) {
    throw new TypeError(
      "A new paper trading aggregate must begin as a draft request without a position."
    );
  }
}

export function validatePaperTradingTransition(
  currentInput: ValidatedPaperTradingState,
  nextInput: ValidatedPaperTradingState
): void {
  const current = validatePaperTradingState(
    currentInput.request,
    currentInput.position
  );
  const next = validatePaperTradingState(
    nextInput.request,
    nextInput.position
  );

  requireRequestIdentityStable(current.request, next.request);

  if (
    current.request.status === "draft" &&
    next.request.status === "awaiting_market_data" &&
    current.position === null &&
    next.position === null
  ) {
    return;
  }

  if (
    (current.request.status === "draft" ||
      current.request.status === "awaiting_market_data") &&
    (next.request.status === "cancelled" ||
      next.request.status === "expired") &&
    current.position === null &&
    next.position === null
  ) {
    return;
  }

  if (
    current.request.status === "awaiting_market_data" &&
    next.request.status === "active" &&
    current.position === null &&
    next.position?.status === "open"
  ) {
    return;
  }

  if (
    current.request.status === "active" &&
    next.request.status === "completed" &&
    current.position?.status === "open" &&
    next.position?.status === "closed"
  ) {
    if (!sameOpenPositionIdentity(current.position, next.position)) {
      throw new TypeError(
        "Closing a paper position must preserve its original open-position identity."
      );
    }
    return;
  }

  throw new TypeError(
    `Unsupported paper trading transition: ${current.request.status} -> ${next.request.status}.`
  );
}
