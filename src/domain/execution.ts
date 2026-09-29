import {
  createCanonicalInstrumentRef,
  type CanonicalInstrumentRef
} from "./broker";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export const orderSides = ["buy", "sell"] as const;
export type OrderSide = (typeof orderSides)[number];

export const canonicalOrderTypes = [
  "market",
  "limit",
  "stop_market",
  "stop_limit"
] as const;
export type CanonicalOrderType = (typeof canonicalOrderTypes)[number];

export const productTypes = ["delivery", "intraday", "margin", "other"] as const;
export type ProductType = (typeof productTypes)[number];

export const orderValidities = ["day", "ioc"] as const;
export type OrderValidity = (typeof orderValidities)[number];

export type ExecutionIntentStatus =
  | "draft"
  | "awaiting_confirmation"
  | "confirmed"
  | "submitting"
  | "broker_acknowledged"
  | "partially_filled"
  | "filled"
  | "rejected"
  | "cancelled"
  | "expired"
  | "unknown_reconciling";

export interface CanonicalOrderDraft {
  readonly instrument: CanonicalInstrumentRef;
  readonly side: OrderSide;
  readonly quantity: number;
  readonly orderType: CanonicalOrderType;
  readonly productType: ProductType;
  readonly validity: OrderValidity;
  readonly limitPrice?: number;
  readonly triggerPrice?: number;
}

export interface ExecutionIntent {
  readonly id: string;
  readonly userId: string;
  readonly brokerConnectionId: string;
  readonly opportunityVersionId: string;
  readonly status: ExecutionIntentStatus;
  readonly orderDraft: CanonicalOrderDraft;
  readonly orderDraftVersion: number;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export interface ExecutionConfirmation {
  readonly id: string;
  readonly intentId: string;
  readonly userId: string;
  readonly orderDraftVersion: number;
  readonly confirmedAt: string;
  readonly confirmationNonceHash: string;
  readonly consumedAt?: string;
}

export interface CreateExecutionIntentInput {
  readonly id: string;
  readonly userId: string;
  readonly brokerConnectionId: string;
  readonly opportunityVersionId: string;
  readonly orderDraft: CanonicalOrderDraft;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export interface CreateExecutionConfirmationInput {
  readonly id: string;
  readonly userId: string;
  readonly orderDraftVersion: number;
  readonly confirmedAt: string;
  readonly confirmationNonceHash: string;
}

export interface ExecutionConfirmationResult {
  readonly intent: ExecutionIntent;
  readonly confirmation: ExecutionConfirmation;
}

function requirePositivePrice(value: number | undefined, name: string): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} must be a finite number greater than zero.`);
  }
  return value;
}

function rejectPrice(
  value: number | undefined,
  name: string,
  orderType: CanonicalOrderType
): void {
  if (value !== undefined) {
    throw new TypeError(`${name} must not be supplied for orderType=${orderType}.`);
  }
}

function requireAllowedValue(
  value: string,
  allowed: readonly string[],
  name: string
): void {
  if (!allowed.includes(value)) {
    throw new TypeError(`${name} is not supported.`);
  }
}

function requirePositiveVersion(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer.`);
  }
  return value;
}

function requireIntentStatus(
  intent: ExecutionIntent,
  expected: ExecutionIntentStatus | readonly ExecutionIntentStatus[],
  action: string
): void {
  const allowed = Array.isArray(expected) ? expected : [expected];
  if (!allowed.includes(intent.status)) {
    throw new TypeError(
      `${action} is not allowed while execution intent status=${intent.status}.`
    );
  }
}

function validateIntentWindow(createdAt: string, expiresAt: string): {
  readonly createdAt: string;
  readonly expiresAt: string;
} {
  const normalizedCreatedAt = requireIso8601Timestamp(createdAt, "createdAt");
  const normalizedExpiresAt = requireIso8601Timestamp(expiresAt, "expiresAt");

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

function requireIntentActiveAt(
  intent: ExecutionIntent,
  value: string,
  name: string
): string {
  const normalized = requireIso8601Timestamp(value, name);
  const atMs = iso8601TimestampMs(normalized, name);
  const createdAtMs = iso8601TimestampMs(intent.createdAt, "intent.createdAt");
  const expiresAtMs = iso8601TimestampMs(intent.expiresAt, "intent.expiresAt");

  if (atMs < createdAtMs) {
    throw new TypeError(`${name} cannot be earlier than intent.createdAt.`);
  }

  if (atMs >= expiresAtMs) {
    throw new TypeError(`${name} must be earlier than intent.expiresAt.`);
  }

  return normalized;
}

/**
 * Creates a provider-neutral order draft only after generic execution-safety
 * checks pass. Broker/exchange-specific tick size, lot size, market state,
 * price-band, margin and entitlement checks remain later pre-trade controls.
 */
export function createCanonicalOrderDraft(
  input: CanonicalOrderDraft
): CanonicalOrderDraft {
  requireAllowedValue(input.side, orderSides, "side");
  requireAllowedValue(input.orderType, canonicalOrderTypes, "orderType");
  requireAllowedValue(input.productType, productTypes, "productType");
  requireAllowedValue(input.validity, orderValidities, "validity");

  if (!Number.isSafeInteger(input.quantity) || input.quantity <= 0) {
    throw new TypeError("quantity must be a positive safe integer.");
  }

  let limitPrice: number | undefined;
  let triggerPrice: number | undefined;

  switch (input.orderType) {
    case "market":
      rejectPrice(input.limitPrice, "limitPrice", input.orderType);
      rejectPrice(input.triggerPrice, "triggerPrice", input.orderType);
      break;
    case "limit":
      limitPrice = requirePositivePrice(input.limitPrice, "limitPrice");
      rejectPrice(input.triggerPrice, "triggerPrice", input.orderType);
      break;
    case "stop_market":
      rejectPrice(input.limitPrice, "limitPrice", input.orderType);
      triggerPrice = requirePositivePrice(input.triggerPrice, "triggerPrice");
      break;
    case "stop_limit":
      limitPrice = requirePositivePrice(input.limitPrice, "limitPrice");
      triggerPrice = requirePositivePrice(input.triggerPrice, "triggerPrice");
      break;
  }

  return {
    ...input,
    instrument: createCanonicalInstrumentRef(input.instrument),
    ...(limitPrice === undefined ? {} : { limitPrice }),
    ...(triggerPrice === undefined ? {} : { triggerPrice })
  };
}

/**
 * New live-execution intents always begin as draft version 1. This function
 * does not authorize submission; it only constructs a validated domain object.
 */
export function createExecutionIntent(
  input: CreateExecutionIntentInput
): ExecutionIntent {
  const window = validateIntentWindow(input.createdAt, input.expiresAt);

  return {
    id: requireNonEmptyText(input.id, "id"),
    userId: requireNonEmptyText(input.userId, "userId"),
    brokerConnectionId: requireNonEmptyText(
      input.brokerConnectionId,
      "brokerConnectionId"
    ),
    opportunityVersionId: requireNonEmptyText(
      input.opportunityVersionId,
      "opportunityVersionId"
    ),
    status: "draft",
    orderDraft: createCanonicalOrderDraft(input.orderDraft),
    orderDraftVersion: 1,
    createdAt: window.createdAt,
    expiresAt: window.expiresAt
  };
}

/**
 * Moves a validated draft into user-review state. Authorization, opportunity
 * freshness, broker capability, TOTP/AAL2 and other server-side pre-trade
 * controls remain mandatory outside this pure domain transition.
 */
export function prepareExecutionIntentForConfirmation(
  intent: ExecutionIntent,
  preparedAt: string
): ExecutionIntent {
  requireIntentStatus(intent, "draft", "prepareExecutionIntentForConfirmation");
  requireIntentActiveAt(intent, preparedAt, "preparedAt");

  return {
    ...intent,
    orderDraft: createCanonicalOrderDraft(intent.orderDraft),
    orderDraftVersion: requirePositiveVersion(
      intent.orderDraftVersion,
      "orderDraftVersion"
    ),
    status: "awaiting_confirmation"
  };
}

/**
 * Any order edit invalidates the prior review state and increments the draft
 * version. Confirmed/submitting/broker states cannot be silently rewritten.
 */
export function reviseExecutionIntentOrderDraft(
  intent: ExecutionIntent,
  orderDraft: CanonicalOrderDraft,
  revisedAt: string
): ExecutionIntent {
  requireIntentStatus(
    intent,
    ["draft", "awaiting_confirmation"],
    "reviseExecutionIntentOrderDraft"
  );
  requireIntentActiveAt(intent, revisedAt, "revisedAt");

  const currentVersion = requirePositiveVersion(
    intent.orderDraftVersion,
    "orderDraftVersion"
  );

  if (currentVersion >= Number.MAX_SAFE_INTEGER) {
    throw new TypeError("orderDraftVersion cannot be incremented safely.");
  }

  return {
    ...intent,
    status: "draft",
    orderDraft: createCanonicalOrderDraft(orderDraft),
    orderDraftVersion: currentVersion + 1
  };
}

/**
 * Creates confirmation evidence for the exact reviewed user/intent/draft
 * version. The caller must already have enforced authenticated ownership,
 * current capability and fresh AAL2/TOTP policy.
 */
export function confirmExecutionIntent(
  intent: ExecutionIntent,
  input: CreateExecutionConfirmationInput
): ExecutionConfirmationResult {
  requireIntentStatus(intent, "awaiting_confirmation", "confirmExecutionIntent");

  if (input.userId !== intent.userId) {
    throw new TypeError("Confirmation userId must match the execution intent userId.");
  }

  const intentVersion = requirePositiveVersion(
    intent.orderDraftVersion,
    "intent.orderDraftVersion"
  );
  const requestedVersion = requirePositiveVersion(
    input.orderDraftVersion,
    "orderDraftVersion"
  );

  if (requestedVersion !== intentVersion) {
    throw new TypeError(
      "Confirmation orderDraftVersion must match the reviewed execution intent version."
    );
  }

  const confirmedAt = requireIntentActiveAt(
    intent,
    input.confirmedAt,
    "confirmedAt"
  );
  const orderDraft = createCanonicalOrderDraft(intent.orderDraft);

  return {
    intent: {
      ...intent,
      status: "confirmed",
      orderDraft
    },
    confirmation: {
      id: requireNonEmptyText(input.id, "confirmation.id"),
      intentId: intent.id,
      userId: intent.userId,
      orderDraftVersion: intentVersion,
      confirmedAt,
      confirmationNonceHash: requireNonEmptyText(
        input.confirmationNonceHash,
        "confirmationNonceHash"
      )
    }
  };
}

/**
 * Consumes confirmation exactly once and moves the intent to submitting.
 * Broker submission must occur only after this transition is durably committed
 * together with the submission attempt in the persistence layer.
 */
export function consumeExecutionConfirmationForSubmission(
  intent: ExecutionIntent,
  confirmation: ExecutionConfirmation,
  consumedAt: string
): ExecutionConfirmationResult {
  requireIntentStatus(
    intent,
    "confirmed",
    "consumeExecutionConfirmationForSubmission"
  );

  if (confirmation.consumedAt !== undefined) {
    throw new TypeError("Execution confirmation has already been consumed.");
  }

  if (
    confirmation.intentId !== intent.id ||
    confirmation.userId !== intent.userId ||
    confirmation.orderDraftVersion !== intent.orderDraftVersion
  ) {
    throw new TypeError(
      "Execution confirmation does not match the exact intent/user/order-draft version."
    );
  }

  requireNonEmptyText(confirmation.id, "confirmation.id");
  requireNonEmptyText(
    confirmation.confirmationNonceHash,
    "confirmationNonceHash"
  );
  const normalizedConfirmedAt = requireIntentActiveAt(
    intent,
    confirmation.confirmedAt,
    "confirmation.confirmedAt"
  );
  const normalizedConsumedAt = requireIntentActiveAt(
    intent,
    consumedAt,
    "consumedAt"
  );

  if (
    iso8601TimestampMs(normalizedConsumedAt, "consumedAt") <
    iso8601TimestampMs(normalizedConfirmedAt, "confirmation.confirmedAt")
  ) {
    throw new TypeError("consumedAt cannot be earlier than confirmation.confirmedAt.");
  }

  return {
    intent: {
      ...intent,
      status: "submitting",
      orderDraft: createCanonicalOrderDraft(intent.orderDraft),
      orderDraftVersion: requirePositiveVersion(
        intent.orderDraftVersion,
        "intent.orderDraftVersion"
      )
    },
    confirmation: {
      ...confirmation,
      confirmedAt: normalizedConfirmedAt,
      consumedAt: normalizedConsumedAt
    }
  };
}
