import {
  createCanonicalInstrumentRef,
  type CanonicalInstrumentRef
} from "./broker";
import {
  createPaperFillEvidence,
  validatePaperFollowRequest,
  type PaperFillEvidence,
  type PaperFollowRequest
} from "./paper-follow";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export const paperTradeDirections = ["long", "short"] as const;
export type PaperTradeDirection = (typeof paperTradeDirections)[number];

export const paperExitReasons = [
  "manual",
  "stop_loss",
  "target",
  "strategy_exit"
] as const;
export type PaperExitReason = (typeof paperExitReasons)[number];

export interface PaperTradePlanInput {
  readonly opportunityVersionId: string;
  readonly direction: PaperTradeDirection;
  readonly quantity: number;
  readonly intendedEntry: number;
  readonly stopLoss: number;
  readonly target?: number | null;
}

export interface PaperTradePlan extends PaperTradePlanInput {
  readonly target: number | null;
  readonly notional: number;
  readonly riskPerUnit: number;
  readonly riskAmount: number;
  readonly rewardPerUnit: number | null;
  readonly rewardAmount: number | null;
  readonly riskReward: number | null;
}

export interface PaperPosition {
  readonly id: string;
  readonly paperFollowRequestId: string;
  readonly opportunityVersionId: string;
  readonly instrument: CanonicalInstrumentRef;
  readonly direction: PaperTradeDirection;
  readonly quantity: number;
  readonly entryPrice: number;
  readonly openedAt: string;
  readonly stopLoss: number;
  readonly target: number | null;
  readonly status: "open" | "closed";
  readonly entryEvidence: PaperFillEvidence;
  readonly closedAt?: string;
  readonly exitPrice?: number;
  readonly exitReason?: PaperExitReason;
  readonly exitEvidence?: PaperFillEvidence;
  readonly realizedPnl?: number;
  readonly realizedReturnPct?: number;
}

export interface PaperMarkEvidence {
  readonly positionId: string;
  readonly methodologyVersion: string;
  readonly marketDataSourceReference: string;
  readonly markedAt: string;
  readonly markPrice: number;
}

export type PaperExitTrigger = "none" | "stop_loss" | "target";

export interface PaperPositionMark {
  readonly positionId: string;
  readonly markedAt: string;
  readonly markPrice: number;
  /** Gross unrealized P&L. Entry slippage is already reflected in entryPrice. */
  readonly unrealizedPnl: number;
  readonly unrealizedReturnPct: number;
  /**
   * Known simulated charges already incurred on the entry fill.
   * Future exit charges are intentionally not guessed for an open position.
   */
  readonly entrySimulatedCharges: number;
  readonly unrealizedPnlAfterKnownCharges: number;
  readonly unrealizedReturnPctAfterKnownCharges: number;
  readonly exitTrigger: PaperExitTrigger;
  readonly methodologyVersion: string;
  readonly marketDataSourceReference: string;
}

export interface PaperClosedCostAdjustedPnl {
  /** Gross P&L from slippage-adjusted simulated entry/exit prices. */
  readonly grossRealizedPnl: number;
  readonly grossRealizedReturnPct: number;
  readonly entrySimulatedCharges: number;
  readonly exitSimulatedCharges: number;
  readonly totalSimulatedCharges: number;
  /**
   * Gross P&L less explicit simulated charges only.
   * Slippage is not subtracted again because fill prices already include it.
   */
  readonly realizedPnlAfterSimulatedCharges: number;
  readonly realizedReturnPctAfterSimulatedCharges: number;
}

export interface OpenPaperPositionInput {
  readonly id: string;
  readonly request: PaperFollowRequest;
  readonly plan: PaperTradePlan;
  readonly entryEvidence: PaperFillEvidence;
}

export interface OpenPaperPositionResult {
  readonly request: PaperFollowRequest;
  readonly position: PaperPosition;
}

export interface ClosePaperPositionInput {
  readonly request: PaperFollowRequest;
  readonly position: PaperPosition;
  readonly exitEvidence: PaperFillEvidence;
  readonly exitReason: PaperExitReason;
}

export interface ClosePaperPositionResult {
  readonly request: PaperFollowRequest;
  readonly position: PaperPosition;
}

function requirePositiveFinite(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} must be a finite number greater than zero.`);
  }
  return value;
}

function requirePositiveSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer.`);
  }
  return value;
}

function requirePaperTradeDirection(
  value: PaperTradeDirection,
  name: string
): PaperTradeDirection {
  if (!(paperTradeDirections as readonly string[]).includes(value)) {
    throw new TypeError(`${name} is not supported.`);
  }
  return value;
}

function requireExitReason(value: PaperExitReason): PaperExitReason {
  if (!(paperExitReasons as readonly string[]).includes(value)) {
    throw new TypeError("exitReason is not supported.");
  }
  return value;
}

function directionForRequest(request: PaperFollowRequest): PaperTradeDirection {
  return request.orderDraft.side === "buy" ? "long" : "short";
}

function pnlFor(
  direction: PaperTradeDirection,
  entryPrice: number,
  currentPrice: number,
  quantity: number
): number {
  const perUnit =
    direction === "long"
      ? currentPrice - entryPrice
      : entryPrice - currentPrice;
  return perUnit * quantity;
}

function returnPctFor(
  pnl: number,
  entryPrice: number,
  quantity: number
): number {
  return (pnl / (entryPrice * quantity)) * 100;
}

/**
 * Returns explicit simulated charges recorded on a validated paper fill.
 *
 * Deliberately excludes slippageCost because simulatedFillPrice already includes
 * slippage. Subtracting slippageCost here would double-count execution friction.
 */
export function paperFillSimulatedCharges(
  evidenceInput: PaperFillEvidence
): number {
  const evidence = createPaperFillEvidence(evidenceInput);
  return evidence.executionFriction?.totalSimulatedCharges ?? 0;
}

function requireOpenPosition(position: PaperPosition): void {
  if (position.status !== "open") {
    throw new TypeError("Paper position must be open.");
  }
}

function validateOpenPaperPosition(
  input: PaperPosition
): PaperPosition {
  requireOpenPosition(input);

  if (
    input.closedAt !== undefined ||
    input.exitPrice !== undefined ||
    input.exitReason !== undefined ||
    input.exitEvidence !== undefined ||
    input.realizedPnl !== undefined ||
    input.realizedReturnPct !== undefined
  ) {
    throw new TypeError(
      "Open paper position must not contain closed-position fields."
    );
  }

  const entryEvidence = createPaperFillEvidence(input.entryEvidence);
  const position: PaperPosition = {
    id: requireNonEmptyText(input.id, "position.id"),
    paperFollowRequestId: requireNonEmptyText(
      input.paperFollowRequestId,
      "position.paperFollowRequestId"
    ),
    opportunityVersionId: requireNonEmptyText(
      input.opportunityVersionId,
      "position.opportunityVersionId"
    ),
    instrument: createCanonicalInstrumentRef(input.instrument),
    direction: requirePaperTradeDirection(
      input.direction,
      "position.direction"
    ),
    quantity: requirePositiveSafeInteger(
      input.quantity,
      "position.quantity"
    ),
    entryPrice: requirePositiveFinite(
      input.entryPrice,
      "position.entryPrice"
    ),
    openedAt: requireIso8601Timestamp(
      input.openedAt,
      "position.openedAt"
    ),
    stopLoss: requirePositiveFinite(
      input.stopLoss,
      "position.stopLoss"
    ),
    target:
      input.target === null
        ? null
        : requirePositiveFinite(input.target, "position.target"),
    status: "open",
    entryEvidence
  };

  if (entryEvidence.paperFollowRequestId !== position.paperFollowRequestId) {
    throw new TypeError(
      "Paper position entry evidence must match paperFollowRequestId."
    );
  }
  if (entryEvidence.quantity !== position.quantity) {
    throw new TypeError(
      "Paper position entry evidence quantity must match position quantity."
    );
  }

  validatePlanAgainstEntry(
    createPaperTradePlan({
      opportunityVersionId: position.opportunityVersionId,
      direction: position.direction,
      quantity: position.quantity,
      intendedEntry: position.entryPrice,
      stopLoss: position.stopLoss,
      target: position.target
    }),
    position.entryPrice
  );

  return position;
}

function requireStoredComputedNumber(
  value: number | undefined,
  expected: number,
  name: string
): number {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite computed value.`);
  }

  const tolerance =
    Number.EPSILON * Math.max(1, Math.abs(expected)) * 16;
  if (Math.abs(value! - expected) > tolerance) {
    throw new TypeError(
      `${name} does not match the value derived from paper fill evidence.`
    );
  }

  return expected;
}

/**
 * Revalidates a paper-position snapshot loaded from a persistence boundary.
 * Derived P&L fields are recomputed rather than trusted from stored values.
 */
export function validatePaperPositionSnapshot(
  input: PaperPosition
): PaperPosition {
  if (input.status === "open") {
    return validateOpenPaperPosition(input);
  }
  if (input.status !== "closed") {
    throw new TypeError("Paper position status is not supported.");
  }

  const openBase = validateOpenPaperPosition({
    id: input.id,
    paperFollowRequestId: input.paperFollowRequestId,
    opportunityVersionId: input.opportunityVersionId,
    instrument: input.instrument,
    direction: input.direction,
    quantity: input.quantity,
    entryPrice: input.entryPrice,
    openedAt: input.openedAt,
    stopLoss: input.stopLoss,
    target: input.target,
    status: "open",
    entryEvidence: input.entryEvidence
  });

  if (
    input.closedAt === undefined ||
    input.exitPrice === undefined ||
    input.exitReason === undefined ||
    input.exitEvidence === undefined ||
    input.realizedPnl === undefined ||
    input.realizedReturnPct === undefined
  ) {
    throw new TypeError(
      "Closed paper position requires complete exit evidence and realized P&L."
    );
  }

  const exitReason = requireExitReason(input.exitReason);
  const exitEvidence = createPaperFillEvidence(input.exitEvidence);
  const closedAt = requireIso8601Timestamp(
    input.closedAt,
    "position.closedAt"
  );
  const exitPrice = requirePositiveFinite(
    input.exitPrice,
    "position.exitPrice"
  );
  const openedAtMs = iso8601TimestampMs(
    openBase.openedAt,
    "position.openedAt"
  );

  if (
    exitEvidence.paperFollowRequestId !==
      openBase.paperFollowRequestId ||
    exitEvidence.quantity !== openBase.quantity
  ) {
    throw new TypeError(
      "Paper position exit evidence must match the request and quantity."
    );
  }

  if (closedAt !== exitEvidence.simulatedFillTimestamp) {
    throw new TypeError(
      "position.closedAt must match exitEvidence.simulatedFillTimestamp."
    );
  }
  if (exitPrice !== exitEvidence.simulatedFillPrice) {
    throw new TypeError(
      "position.exitPrice must match exitEvidence.simulatedFillPrice."
    );
  }
  if (iso8601TimestampMs(closedAt, "position.closedAt") < openedAtMs) {
    throw new TypeError(
      "Closed paper position cannot predate position.openedAt."
    );
  }
  if (
    iso8601TimestampMs(
      exitEvidence.referenceTimestamp,
      "position.exitEvidence.referenceTimestamp"
    ) < openedAtMs
  ) {
    throw new TypeError(
      "Paper position exit market-data reference cannot predate position.openedAt."
    );
  }

  const realizedPnl = pnlFor(
    openBase.direction,
    openBase.entryPrice,
    exitPrice,
    openBase.quantity
  );
  const realizedReturnPct = returnPctFor(
    realizedPnl,
    openBase.entryPrice,
    openBase.quantity
  );

  requireStoredComputedNumber(
    input.realizedPnl,
    realizedPnl,
    "position.realizedPnl"
  );
  requireStoredComputedNumber(
    input.realizedReturnPct,
    realizedReturnPct,
    "position.realizedReturnPct"
  );

  return {
    ...openBase,
    status: "closed",
    closedAt,
    exitPrice,
    exitReason,
    exitEvidence,
    realizedPnl,
    realizedReturnPct
  };
}

function validatePlanAgainstEntry(
  plan: PaperTradePlan,
  entryPrice: number
): void {
  if (plan.direction === "long") {
    if (plan.stopLoss >= entryPrice) {
      throw new TypeError(
        "A long paper position requires stopLoss below the simulated entry fill."
      );
    }
    if (plan.target !== null && plan.target <= entryPrice) {
      throw new TypeError(
        "A long paper position requires target above the simulated entry fill."
      );
    }
    return;
  }

  if (plan.stopLoss <= entryPrice) {
    throw new TypeError(
      "A short paper position requires stopLoss above the simulated entry fill."
    );
  }
  if (plan.target !== null && plan.target >= entryPrice) {
    throw new TypeError(
      "A short paper position requires target below the simulated entry fill."
    );
  }
}

function requireFillBinding(
  request: PaperFollowRequest,
  evidence: PaperFillEvidence,
  label: string
): void {
  if (evidence.paperFollowRequestId !== request.id) {
    throw new TypeError(
      `${label}.paperFollowRequestId must match the paper follow request.`
    );
  }
  if (evidence.quantity !== request.orderDraft.quantity) {
    throw new TypeError(
      `${label}.quantity must match the paper follow request quantity.`
    );
  }
}

function requirePositionRequestBinding(
  request: PaperFollowRequest,
  position: PaperPosition
): void {
  if (request.id !== position.paperFollowRequestId) {
    throw new TypeError(
      "Paper position must belong to the supplied paper follow request."
    );
  }
  if (request.opportunityVersionId !== position.opportunityVersionId) {
    throw new TypeError(
      "Paper position opportunityVersionId must match the paper follow request."
    );
  }
  if (request.orderDraft.quantity !== position.quantity) {
    throw new TypeError(
      "Paper position quantity must match the paper follow request."
    );
  }
  if (directionForRequest(request) !== position.direction) {
    throw new TypeError(
      "Paper position direction must match the paper follow request order side."
    );
  }

  const requestInstrument = request.orderDraft.instrument;
  const positionInstrument = position.instrument;
  if (
    requestInstrument.market !== positionInstrument.market ||
    requestInstrument.symbol !== positionInstrument.symbol ||
    requestInstrument.instrumentId !== positionInstrument.instrumentId ||
    requestInstrument.brokerInstrumentId !== positionInstrument.brokerInstrumentId
  ) {
    throw new TypeError(
      "Paper position instrument must match the paper follow request instrument."
    );
  }
}

export function createPaperTradePlan(
  input: PaperTradePlanInput
): PaperTradePlan {
  const opportunityVersionId = requireNonEmptyText(
    input.opportunityVersionId,
    "opportunityVersionId"
  );
  const direction = requirePaperTradeDirection(input.direction, "direction");
  const quantity = requirePositiveSafeInteger(input.quantity, "quantity");
  const intendedEntry = requirePositiveFinite(
    input.intendedEntry,
    "intendedEntry"
  );
  const stopLoss = requirePositiveFinite(input.stopLoss, "stopLoss");
  const target =
    input.target === undefined || input.target === null
      ? null
      : requirePositiveFinite(input.target, "target");

  if (direction === "long") {
    if (stopLoss >= intendedEntry) {
      throw new TypeError(
        "A long paper plan requires stopLoss below intendedEntry."
      );
    }
    if (target !== null && target <= intendedEntry) {
      throw new TypeError(
        "A long paper plan requires target above intendedEntry."
      );
    }
  } else {
    if (stopLoss <= intendedEntry) {
      throw new TypeError(
        "A short paper plan requires stopLoss above intendedEntry."
      );
    }
    if (target !== null && target >= intendedEntry) {
      throw new TypeError(
        "A short paper plan requires target below intendedEntry."
      );
    }
  }

  const riskPerUnit = Math.abs(intendedEntry - stopLoss);
  const rewardPerUnit =
    target === null ? null : Math.abs(target - intendedEntry);
  const riskAmount = riskPerUnit * quantity;
  const rewardAmount =
    rewardPerUnit === null ? null : rewardPerUnit * quantity;

  return {
    opportunityVersionId,
    direction,
    quantity,
    intendedEntry,
    stopLoss,
    target,
    notional: intendedEntry * quantity,
    riskPerUnit,
    riskAmount,
    rewardPerUnit,
    rewardAmount,
    riskReward:
      rewardAmount === null ? null : rewardAmount / riskAmount
  };
}

export function createPaperMarkEvidence(
  input: PaperMarkEvidence
): PaperMarkEvidence {
  return {
    positionId: requireNonEmptyText(input.positionId, "positionId"),
    methodologyVersion: requireNonEmptyText(
      input.methodologyVersion,
      "methodologyVersion"
    ),
    marketDataSourceReference: requireNonEmptyText(
      input.marketDataSourceReference,
      "marketDataSourceReference"
    ),
    markedAt: requireIso8601Timestamp(input.markedAt, "markedAt"),
    markPrice: requirePositiveFinite(input.markPrice, "markPrice")
  };
}

export function openPaperPosition(
  input: OpenPaperPositionInput
): OpenPaperPositionResult {
  const request = validatePaperFollowRequest(input.request);
  const plan = createPaperTradePlan(input.plan);
  const entryEvidence = createPaperFillEvidence(input.entryEvidence);

  if (request.status !== "awaiting_market_data") {
    throw new TypeError(
      "Paper follow request must be awaiting_market_data before a simulated entry fill can open a position."
    );
  }

  if (plan.opportunityVersionId !== request.opportunityVersionId) {
    throw new TypeError(
      "Paper plan opportunityVersionId must match the paper follow request."
    );
  }

  const requestDirection = directionForRequest(request);
  if (plan.direction !== requestDirection) {
    throw new TypeError(
      "Paper plan direction must match the paper follow request order side."
    );
  }

  if (plan.quantity !== request.orderDraft.quantity) {
    throw new TypeError(
      "Paper plan quantity must match the paper follow request quantity."
    );
  }

  requireFillBinding(request, entryEvidence, "entryEvidence");

  const openedAt = requireIso8601Timestamp(
    entryEvidence.simulatedFillTimestamp,
    "entryEvidence.simulatedFillTimestamp"
  );
  const openedAtMs = iso8601TimestampMs(openedAt, "openedAt");
  const referenceAtMs = iso8601TimestampMs(
    entryEvidence.referenceTimestamp,
    "entryEvidence.referenceTimestamp"
  );
  const createdAtMs = iso8601TimestampMs(request.createdAt, "request.createdAt");
  const expiresAtMs = iso8601TimestampMs(request.expiresAt, "request.expiresAt");

  if (referenceAtMs < createdAtMs || referenceAtMs >= expiresAtMs) {
    throw new TypeError(
      "Entry market-data reference must occur inside the paper follow request window."
    );
  }

  if (openedAtMs < createdAtMs || openedAtMs >= expiresAtMs) {
    throw new TypeError(
      "Simulated entry fill must occur inside the paper follow request window."
    );
  }

  const entryPrice = requirePositiveFinite(
    entryEvidence.simulatedFillPrice,
    "entryEvidence.simulatedFillPrice"
  );
  validatePlanAgainstEntry(plan, entryPrice);

  return {
    request: {
      ...request,
      status: "active"
    },
    position: {
      id: requireNonEmptyText(input.id, "position.id"),
      paperFollowRequestId: request.id,
      opportunityVersionId: request.opportunityVersionId,
      instrument: request.orderDraft.instrument,
      direction: plan.direction,
      quantity: plan.quantity,
      entryPrice,
      openedAt,
      stopLoss: plan.stopLoss,
      target: plan.target,
      status: "open",
      entryEvidence
    }
  };
}

export function markPaperPosition(
  positionInput: PaperPosition,
  evidenceInput: PaperMarkEvidence
): PaperPositionMark {
  const position = validatePaperPositionSnapshot(positionInput);
  requireOpenPosition(position);
  const evidence = createPaperMarkEvidence(evidenceInput);

  if (evidence.positionId !== position.id) {
    throw new TypeError("Paper mark positionId must match the open position.");
  }

  if (
    iso8601TimestampMs(evidence.markedAt, "markedAt") <
    iso8601TimestampMs(position.openedAt, "position.openedAt")
  ) {
    throw new TypeError("Paper mark cannot be earlier than position.openedAt.");
  }

  const unrealizedPnl = pnlFor(
    position.direction,
    position.entryPrice,
    evidence.markPrice,
    position.quantity
  );
  const entrySimulatedCharges = paperFillSimulatedCharges(
    position.entryEvidence
  );
  const unrealizedPnlAfterKnownCharges =
    unrealizedPnl - entrySimulatedCharges;

  const exitTrigger: PaperExitTrigger =
    position.direction === "long"
      ? evidence.markPrice <= position.stopLoss
        ? "stop_loss"
        : position.target !== null && evidence.markPrice >= position.target
          ? "target"
          : "none"
      : evidence.markPrice >= position.stopLoss
        ? "stop_loss"
        : position.target !== null && evidence.markPrice <= position.target
          ? "target"
          : "none";

  return {
    positionId: position.id,
    markedAt: evidence.markedAt,
    markPrice: evidence.markPrice,
    unrealizedPnl,
    unrealizedReturnPct: returnPctFor(
      unrealizedPnl,
      position.entryPrice,
      position.quantity
    ),
    entrySimulatedCharges,
    unrealizedPnlAfterKnownCharges,
    unrealizedReturnPctAfterKnownCharges: returnPctFor(
      unrealizedPnlAfterKnownCharges,
      position.entryPrice,
      position.quantity
    ),
    exitTrigger,
    methodologyVersion: evidence.methodologyVersion,
    marketDataSourceReference: evidence.marketDataSourceReference
  };
}

export function calculateClosedPaperPositionCostAdjustedPnl(
  positionInput: PaperPosition
): PaperClosedCostAdjustedPnl {
  const position = validatePaperPositionSnapshot(positionInput);
  if (position.status !== "closed") {
    throw new TypeError(
      "Cost-adjusted realized P&L requires a closed paper position."
    );
  }

  const grossRealizedPnl = position.realizedPnl!;
  const grossRealizedReturnPct = position.realizedReturnPct!;
  const entrySimulatedCharges = paperFillSimulatedCharges(
    position.entryEvidence
  );
  const exitSimulatedCharges = paperFillSimulatedCharges(
    position.exitEvidence!
  );
  const totalSimulatedCharges =
    entrySimulatedCharges + exitSimulatedCharges;

  if (!Number.isFinite(totalSimulatedCharges)) {
    throw new TypeError(
      "Paper simulated charges must remain finite."
    );
  }

  const realizedPnlAfterSimulatedCharges =
    grossRealizedPnl - totalSimulatedCharges;

  return {
    grossRealizedPnl,
    grossRealizedReturnPct,
    entrySimulatedCharges,
    exitSimulatedCharges,
    totalSimulatedCharges,
    realizedPnlAfterSimulatedCharges,
    realizedReturnPctAfterSimulatedCharges: returnPctFor(
      realizedPnlAfterSimulatedCharges,
      position.entryPrice,
      position.quantity
    )
  };
}

export function closePaperPosition(
  input: ClosePaperPositionInput
): ClosePaperPositionResult {
  const request = validatePaperFollowRequest(input.request);
  const position = validatePaperPositionSnapshot(input.position);
  requireOpenPosition(position);
  const exitEvidence = createPaperFillEvidence(input.exitEvidence);

  if (request.status !== "active") {
    throw new TypeError(
      "Paper follow request must be active before its paper position can close."
    );
  }
  requirePositionRequestBinding(request, position);
  requireFillBinding(request, exitEvidence, "exitEvidence");

  const closedAt = requireIso8601Timestamp(
    exitEvidence.simulatedFillTimestamp,
    "exitEvidence.simulatedFillTimestamp"
  );
  const openedAtMs = iso8601TimestampMs(
    position.openedAt,
    "position.openedAt"
  );
  if (iso8601TimestampMs(closedAt, "closedAt") < openedAtMs) {
    throw new TypeError(
      "Simulated exit fill cannot be earlier than position.openedAt."
    );
  }
  if (
    iso8601TimestampMs(
      exitEvidence.referenceTimestamp,
      "exitEvidence.referenceTimestamp"
    ) < openedAtMs
  ) {
    throw new TypeError(
      "Exit market-data reference cannot be earlier than position.openedAt."
    );
  }

  const exitPrice = requirePositiveFinite(
    exitEvidence.simulatedFillPrice,
    "exitEvidence.simulatedFillPrice"
  );
  const realizedPnl = pnlFor(
    position.direction,
    position.entryPrice,
    exitPrice,
    position.quantity
  );

  return {
    request: {
      ...request,
      status: "completed"
    },
    position: {
      ...position,
      status: "closed",
      closedAt,
      exitPrice,
      exitReason: requireExitReason(input.exitReason),
      exitEvidence,
      realizedPnl,
      realizedReturnPct: returnPctFor(
        realizedPnl,
        position.entryPrice,
        position.quantity
      )
    }
  };
}
