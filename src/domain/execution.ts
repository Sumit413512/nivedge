import {
  createCanonicalInstrumentRef,
  type CanonicalInstrumentRef
} from "./broker";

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
  instrument: CanonicalInstrumentRef;
  side: OrderSide;
  quantity: number;
  orderType: CanonicalOrderType;
  productType: ProductType;
  limitPrice?: number;
  triggerPrice?: number;
}

export interface ExecutionIntent {
  id: string;
  userId: string;
  brokerConnectionId: string;
  opportunityVersionId: string;
  status: ExecutionIntentStatus;
  orderDraft: CanonicalOrderDraft;
  orderDraftVersion: number;
  createdAt: string;
  expiresAt: string;
}

export interface ExecutionConfirmation {
  id: string;
  intentId: string;
  userId: string;
  orderDraftVersion: number;
  confirmedAt: string;
  confirmationNonceHash: string;
  consumedAt?: string;
}

function requirePositivePrice(value: number | undefined, name: string): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} must be a finite number greater than zero.`);
  }
  return value;
}

function rejectPrice(value: number | undefined, name: string, orderType: CanonicalOrderType): void {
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

/**
 * Creates a provider-neutral order draft only after generic execution-safety
 * checks pass. Broker/exchange-specific tick size, lot size, market state,
 * price-band, margin and entitlement checks remain later pre-trade controls.
 */
export function createCanonicalOrderDraft(input: CanonicalOrderDraft): CanonicalOrderDraft {
  requireAllowedValue(input.side, orderSides, "side");
  requireAllowedValue(input.orderType, canonicalOrderTypes, "orderType");
  requireAllowedValue(input.productType, productTypes, "productType");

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
