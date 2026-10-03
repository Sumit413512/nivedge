import {
  createCanonicalOrderDraft,
  type CanonicalOrderDraft
} from "./execution";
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
  readonly createdAt: string;
  readonly expiresAt: string;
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
  const terminal = validateTerminalFields(
    input,
    window.createdAt,
    window.expiresAt
  );

  return {
    id: requireNonEmptyText(input.id, "id"),
    userId: requireNonEmptyText(input.userId, "userId"),
    opportunityVersionId: requireNonEmptyText(
      input.opportunityVersionId,
      "opportunityVersionId"
    ),
    status: input.status,
    orderDraft: createCanonicalOrderDraft(input.orderDraft),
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
    )
  };
}
