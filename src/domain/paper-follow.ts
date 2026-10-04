import {
  createCanonicalOrderDraft,
  orderSides,
  type CanonicalOrderDraft,
  type OrderSide
} from "./execution";
import {
  createPaperSetupSnapshot,
  type PaperSetupSnapshot
} from "./paper-setup-snapshot";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export const paperFollowStatuses = [
  "draft",
  "awaiting_market_data",
  "active",
  "completed",
  "cancelled",
  "expired"
] as const;

export type PaperFollowStatus = (typeof paperFollowStatuses)[number];

/** One user-selected paper follow of one immutable published opportunity version. */
export interface PaperFollowRequest {
  readonly id: string;
  readonly userId: string;
  readonly opportunityVersionId: string;
  readonly status: PaperFollowStatus;
  readonly orderDraft: CanonicalOrderDraft;
  readonly setupSnapshot?: PaperSetupSnapshot;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly cancelledAt?: string;
  readonly expiredAt?: string;
}

export interface CreatePaperFollowRequestInput {
  readonly id: string;
  readonly userId: string;
  readonly opportunityVersionId: string;
  readonly orderDraft: CanonicalOrderDraft;
  readonly setupSnapshot?: PaperSetupSnapshot;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export const paperFillPhases = ["entry", "exit"] as const;
export type PaperFillPhase = (typeof paperFillPhases)[number];

export interface PaperExecutionFrictionEvidence {
  readonly policyReference: string;
  readonly phase: PaperFillPhase;
  readonly side: OrderSide;
  readonly observedPrice: number;
  readonly configuredSlippageBps: number;
  readonly effectiveSlippageBps: number;
  readonly priceLimit?: number;
  readonly simulatedPrice: number;
  readonly turnover: number;
  readonly slippageCost: number;
  readonly fixedSimulatedCharge: number;
  readonly turnoverChargeBps: number;
  readonly turnoverSimulatedCharge: number;
  readonly totalSimulatedCharges: number;
  readonly totalExecutionFriction: number;
  readonly assumptions: readonly string[];
}

/**
 * A paper fill is a simulation artifact. It is invalid without an explicit
 * market-data source reference and versioned methodology. It is never broker evidence.
 */
export interface PaperFillEvidence {
  readonly paperFollowRequestId: string;
  readonly executionMode: "paper";
  readonly methodologyVersion: string;
  readonly marketDataSourceReference: string;
  readonly referenceTimestamp: string;
  readonly simulatedFillTimestamp: string;
  readonly simulatedFillPrice: number;
  readonly quantity: number;
  readonly assumptions: readonly string[];
  readonly executionFriction?: PaperExecutionFrictionEvidence;
}

function requireEvidencePositiveFinite(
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

function requireEvidenceNonNegativeFinite(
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

function evidenceNumbersClose(
  actual: number,
  expected: number
): boolean {
  const tolerance =
    Number.EPSILON *
    Math.max(1, Math.abs(actual), Math.abs(expected)) *
    64;
  return Math.abs(actual - expected) <= tolerance;
}

function requireEvidenceComputedNumber(
  actual: number,
  expected: number,
  name: string
): number {
  requireEvidenceNonNegativeFinite(actual, name);
  if (!evidenceNumbersClose(actual, expected)) {
    throw new TypeError(
      `${name} does not match the value derived from paper execution friction evidence.`
    );
  }
  return expected;
}

function validatePaperExecutionFrictionEvidence(
  input: PaperExecutionFrictionEvidence,
  quantity: number,
  simulatedFillPrice: number
): PaperExecutionFrictionEvidence {
  if (
    !(paperFillPhases as readonly string[]).includes(input.phase)
  ) {
    throw new TypeError(
      "executionFriction.phase is not supported."
    );
  }
  if (!(orderSides as readonly string[]).includes(input.side)) {
    throw new TypeError(
      "executionFriction.side is not supported."
    );
  }

  const observedPrice = requireEvidencePositiveFinite(
    input.observedPrice,
    "executionFriction.observedPrice"
  );
  const configuredSlippageBps =
    requireEvidenceNonNegativeFinite(
      input.configuredSlippageBps,
      "executionFriction.configuredSlippageBps"
    );
  const effectiveSlippageBps =
    requireEvidenceNonNegativeFinite(
      input.effectiveSlippageBps,
      "executionFriction.effectiveSlippageBps"
    );
  if (configuredSlippageBps >= 10_000) {
    throw new TypeError(
      "executionFriction.configuredSlippageBps must be less than 10000."
    );
  }
  if (
    effectiveSlippageBps > configuredSlippageBps &&
    !evidenceNumbersClose(
      effectiveSlippageBps,
      configuredSlippageBps
    )
  ) {
    throw new TypeError(
      "executionFriction.effectiveSlippageBps cannot exceed configuredSlippageBps."
    );
  }

  const priceLimit =
    input.priceLimit === undefined
      ? undefined
      : requireEvidencePositiveFinite(
          input.priceLimit,
          "executionFriction.priceLimit"
        );
  const simulatedPrice = requireEvidencePositiveFinite(
    input.simulatedPrice,
    "executionFriction.simulatedPrice"
  );
  if (
    !evidenceNumbersClose(
      simulatedPrice,
      simulatedFillPrice
    )
  ) {
    throw new TypeError(
      "executionFriction.simulatedPrice must match simulatedFillPrice."
    );
  }

  if (
    priceLimit !== undefined &&
    ((input.side === "buy" &&
      simulatedPrice > priceLimit) ||
      (input.side === "sell" &&
        simulatedPrice < priceLimit))
  ) {
    throw new TypeError(
      "executionFriction.simulatedPrice violates the supplied priceLimit."
    );
  }

  const expectedEffectiveSlippageBps =
    (Math.abs(simulatedPrice - observedPrice) /
      observedPrice) *
    10_000;
  requireEvidenceComputedNumber(
    effectiveSlippageBps,
    expectedEffectiveSlippageBps,
    "executionFriction.effectiveSlippageBps"
  );

  const expectedTurnover = simulatedPrice * quantity;
  const turnover = requireEvidenceComputedNumber(
    input.turnover,
    expectedTurnover,
    "executionFriction.turnover"
  );
  const expectedSlippageCost =
    Math.abs(simulatedPrice - observedPrice) * quantity;
  const slippageCost = requireEvidenceComputedNumber(
    input.slippageCost,
    expectedSlippageCost,
    "executionFriction.slippageCost"
  );
  const fixedSimulatedCharge =
    requireEvidenceNonNegativeFinite(
      input.fixedSimulatedCharge,
      "executionFriction.fixedSimulatedCharge"
    );
  const turnoverChargeBps =
    requireEvidenceNonNegativeFinite(
      input.turnoverChargeBps,
      "executionFriction.turnoverChargeBps"
    );
  if (turnoverChargeBps >= 10_000) {
    throw new TypeError(
      "executionFriction.turnoverChargeBps must be less than 10000."
    );
  }
  const turnoverSimulatedCharge =
    requireEvidenceComputedNumber(
      input.turnoverSimulatedCharge,
      turnover * (turnoverChargeBps / 10_000),
      "executionFriction.turnoverSimulatedCharge"
    );
  const totalSimulatedCharges =
    requireEvidenceComputedNumber(
      input.totalSimulatedCharges,
      fixedSimulatedCharge + turnoverSimulatedCharge,
      "executionFriction.totalSimulatedCharges"
    );
  const totalExecutionFriction =
    requireEvidenceComputedNumber(
      input.totalExecutionFriction,
      slippageCost + totalSimulatedCharges,
      "executionFriction.totalExecutionFriction"
    );

  if (
    !Array.isArray(input.assumptions) ||
    input.assumptions.length === 0
  ) {
    throw new TypeError(
      "executionFriction.assumptions must contain at least one assumption."
    );
  }

  return {
    policyReference: requireNonEmptyText(
      input.policyReference,
      "executionFriction.policyReference"
    ),
    phase: input.phase,
    side: input.side,
    observedPrice,
    configuredSlippageBps,
    effectiveSlippageBps:
      expectedEffectiveSlippageBps,
    ...(priceLimit === undefined ? {} : { priceLimit }),
    simulatedPrice,
    turnover,
    slippageCost,
    fixedSimulatedCharge,
    turnoverChargeBps,
    turnoverSimulatedCharge,
    totalSimulatedCharges,
    totalExecutionFriction,
    assumptions: input.assumptions.map(
      (assumption, index) =>
        requireNonEmptyText(
          assumption,
          `executionFriction.assumptions[${index}]`
        )
    )
  };
}

function requireRequestStatus(
  request: PaperFollowRequest,
  expected: PaperFollowStatus | readonly PaperFollowStatus[],
  action: string
): void {
  const allowed: readonly PaperFollowStatus[] =
    typeof expected === "string" ? [expected] : expected;
  if (!allowed.includes(request.status)) {
    throw new TypeError(
      `${action} requires paper follow status=${allowed.join("|")}.`
    );
  }
}

function validateWindow(createdAt: string, expiresAt: string): {
  readonly createdAt: string;
  readonly expiresAt: string;
} {
  const normalizedCreatedAt = requireIso8601Timestamp(
    createdAt,
    "createdAt"
  );
  const normalizedExpiresAt = requireIso8601Timestamp(
    expiresAt,
    "expiresAt"
  );

  if (
    iso8601TimestampMs(normalizedExpiresAt, "expiresAt") <=
    iso8601TimestampMs(normalizedCreatedAt, "createdAt")
  ) {
    throw new TypeError("expiresAt must be later than createdAt.");
  }

  return {
    createdAt: normalizedCreatedAt,
    expiresAt: normalizedExpiresAt
  };
}

function sameCanonicalInstrument(
  left: CanonicalOrderDraft["instrument"],
  right: CanonicalOrderDraft["instrument"]
): boolean {
  return (
    left.market === right.market &&
    left.symbol === right.symbol &&
    left.instrumentId === right.instrumentId &&
    left.brokerInstrumentId === right.brokerInstrumentId
  );
}

function validateSetupSnapshotBinding(
  snapshotInput: PaperSetupSnapshot | undefined,
  opportunityVersionId: string,
  orderDraft: CanonicalOrderDraft,
  createdAt: string,
  expiresAt: string
): PaperSetupSnapshot | undefined {
  if (snapshotInput === undefined) return undefined;

  const snapshot = createPaperSetupSnapshot(snapshotInput);

  if (snapshot.opportunityVersionId !== opportunityVersionId) {
    throw new TypeError(
      "setupSnapshot.opportunityVersionId must match opportunityVersionId."
    );
  }
  if (!sameCanonicalInstrument(snapshot.instrument, orderDraft.instrument)) {
    throw new TypeError(
      "setupSnapshot.instrument must match orderDraft.instrument."
    );
  }

  const expectedDirection =
    orderDraft.side === "buy" ? "long" : "short";
  if (snapshot.direction !== expectedDirection) {
    throw new TypeError(
      "setupSnapshot.direction must match orderDraft.side."
    );
  }

  if (
    iso8601TimestampMs(snapshot.capturedAt, "setupSnapshot.capturedAt") !==
    iso8601TimestampMs(createdAt, "createdAt")
  ) {
    throw new TypeError(
      "setupSnapshot.capturedAt must match request createdAt."
    );
  }

  if (
    snapshot.validUntil !== undefined &&
    iso8601TimestampMs(expiresAt, "expiresAt") >
      iso8601TimestampMs(
        snapshot.validUntil,
        "setupSnapshot.validUntil"
      )
  ) {
    throw new TypeError(
      "Paper follow expiresAt cannot be later than setupSnapshot.validUntil."
    );
  }

  return snapshot;
}

function validateTerminalFields(
  input: PaperFollowRequest,
  createdAt: string,
  expiresAt: string
): {
  readonly cancelledAt?: string;
  readonly expiredAt?: string;
} {
  const cancelledAt =
    input.cancelledAt === undefined
      ? undefined
      : requireIso8601Timestamp(input.cancelledAt, "cancelledAt");
  const expiredAt =
    input.expiredAt === undefined
      ? undefined
      : requireIso8601Timestamp(input.expiredAt, "expiredAt");

  if (cancelledAt !== undefined && expiredAt !== undefined) {
    throw new TypeError(
      "A paper follow request cannot contain both cancelledAt and expiredAt."
    );
  }

  if (input.status === "cancelled") {
    if (cancelledAt === undefined) {
      throw new TypeError(
        "cancelledAt is required when paper follow status=cancelled."
      );
    }
    if (expiredAt !== undefined) {
      throw new TypeError(
        "expiredAt must not be supplied when paper follow status=cancelled."
      );
    }

    const cancelledAtMs = iso8601TimestampMs(cancelledAt, "cancelledAt");
    if (
      cancelledAtMs < iso8601TimestampMs(createdAt, "createdAt") ||
      cancelledAtMs >= iso8601TimestampMs(expiresAt, "expiresAt")
    ) {
      throw new TypeError(
        "cancelledAt must occur inside the paper follow request window."
      );
    }

    return { cancelledAt };
  }

  if (input.status === "expired") {
    if (expiredAt === undefined) {
      throw new TypeError(
        "expiredAt is required when paper follow status=expired."
      );
    }
    if (cancelledAt !== undefined) {
      throw new TypeError(
        "cancelledAt must not be supplied when paper follow status=expired."
      );
    }

    if (
      iso8601TimestampMs(expiredAt, "expiredAt") <
      iso8601TimestampMs(expiresAt, "expiresAt")
    ) {
      throw new TypeError(
        "expiredAt cannot be earlier than the paper follow request expiresAt."
      );
    }

    return { expiredAt };
  }

  if (cancelledAt !== undefined || expiredAt !== undefined) {
    throw new TypeError(
      "Terminal timestamps are allowed only for cancelled or expired paper follow requests."
    );
  }

  return {};
}

export function validatePaperFollowRequest(
  input: PaperFollowRequest
): PaperFollowRequest {
  if (
    !(paperFollowStatuses as readonly string[]).includes(input.status)
  ) {
    throw new TypeError("status is not supported for a paper follow request.");
  }

  const window = validateWindow(input.createdAt, input.expiresAt);
  const opportunityVersionId = requireNonEmptyText(
    input.opportunityVersionId,
    "opportunityVersionId"
  );
  const orderDraft = createCanonicalOrderDraft(input.orderDraft);
  const setupSnapshot = validateSetupSnapshotBinding(
    input.setupSnapshot,
    opportunityVersionId,
    orderDraft,
    window.createdAt,
    window.expiresAt
  );
  const terminal = validateTerminalFields(
    input,
    window.createdAt,
    window.expiresAt
  );

  return {
    id: requireNonEmptyText(input.id, "id"),
    userId: requireNonEmptyText(input.userId, "userId"),
    opportunityVersionId,
    status: input.status,
    orderDraft,
    ...(setupSnapshot === undefined ? {} : { setupSnapshot }),
    createdAt: window.createdAt,
    expiresAt: window.expiresAt,
    ...terminal
  };
}

export function createPaperFollowRequest(
  input: CreatePaperFollowRequestInput
): PaperFollowRequest {
  return validatePaperFollowRequest({
    ...input,
    status: "draft"
  });
}

export function preparePaperFollowForMarketData(
  request: PaperFollowRequest,
  preparedAt: string
): PaperFollowRequest {
  const validatedRequest = validatePaperFollowRequest(request);
  requireRequestStatus(
    validatedRequest,
    "draft",
    "preparePaperFollowForMarketData"
  );

  const normalizedPreparedAt = requireIso8601Timestamp(
    preparedAt,
    "preparedAt"
  );
  const preparedAtMs = iso8601TimestampMs(
    normalizedPreparedAt,
    "preparedAt"
  );

  if (
    preparedAtMs <
      iso8601TimestampMs(
        validatedRequest.createdAt,
        "validatedRequest.createdAt"
      ) ||
    preparedAtMs >=
      iso8601TimestampMs(
        validatedRequest.expiresAt,
        "validatedRequest.expiresAt"
      )
  ) {
    throw new TypeError(
      "preparedAt must occur inside the paper follow request window."
    );
  }

  return {
    ...validatedRequest,
    status: "awaiting_market_data"
  };
}

export function cancelPaperFollowRequest(
  request: PaperFollowRequest,
  cancelledAt: string
): PaperFollowRequest {
  const validatedRequest = validatePaperFollowRequest(request);
  requireRequestStatus(
    validatedRequest,
    ["draft", "awaiting_market_data"],
    "cancelPaperFollowRequest"
  );

  return validatePaperFollowRequest({
    ...validatedRequest,
    status: "cancelled",
    cancelledAt: requireIso8601Timestamp(cancelledAt, "cancelledAt")
  });
}

export function expirePaperFollowRequest(
  request: PaperFollowRequest,
  expiredAt: string
): PaperFollowRequest {
  const validatedRequest = validatePaperFollowRequest(request);
  requireRequestStatus(
    validatedRequest,
    ["draft", "awaiting_market_data"],
    "expirePaperFollowRequest"
  );

  return validatePaperFollowRequest({
    ...validatedRequest,
    status: "expired",
    expiredAt: requireIso8601Timestamp(expiredAt, "expiredAt")
  });
}

export function createPaperFillEvidence(
  input: PaperFillEvidence
): PaperFillEvidence {
  if (input.executionMode !== "paper") {
    throw new TypeError(
      "Paper fill evidence must use executionMode=paper."
    );
  }

  if (
    !Number.isFinite(input.simulatedFillPrice) ||
    input.simulatedFillPrice <= 0
  ) {
    throw new TypeError(
      "simulatedFillPrice must be a finite number greater than zero."
    );
  }

  if (!Number.isSafeInteger(input.quantity) || input.quantity <= 0) {
    throw new TypeError(
      "quantity must be a positive safe integer."
    );
  }

  if (!Array.isArray(input.assumptions)) {
    throw new TypeError("assumptions must be an array of strings.");
  }

  const referenceTimestamp = requireIso8601Timestamp(
    input.referenceTimestamp,
    "referenceTimestamp"
  );
  const simulatedFillTimestamp = requireIso8601Timestamp(
    input.simulatedFillTimestamp,
    "simulatedFillTimestamp"
  );

  if (
    iso8601TimestampMs(
      simulatedFillTimestamp,
      "simulatedFillTimestamp"
    ) <
    iso8601TimestampMs(referenceTimestamp, "referenceTimestamp")
  ) {
    throw new TypeError(
      "simulatedFillTimestamp cannot be earlier than referenceTimestamp."
    );
  }

  const executionFriction =
    input.executionFriction === undefined
      ? undefined
      : validatePaperExecutionFrictionEvidence(
          input.executionFriction,
          input.quantity,
          input.simulatedFillPrice
        );

  return {
    ...input,
    paperFollowRequestId: requireNonEmptyText(
      input.paperFollowRequestId,
      "paperFollowRequestId"
    ),
    methodologyVersion: requireNonEmptyText(
      input.methodologyVersion,
      "methodologyVersion"
    ),
    marketDataSourceReference: requireNonEmptyText(
      input.marketDataSourceReference,
      "marketDataSourceReference"
    ),
    referenceTimestamp,
    simulatedFillTimestamp,
    assumptions: input.assumptions.map((assumption, index) =>
      requireNonEmptyText(
        assumption,
        `assumptions[${index}]`
      )
    ),
    ...(executionFriction === undefined
      ? {}
      : { executionFriction })
  };
}
