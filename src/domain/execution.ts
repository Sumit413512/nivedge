import type { CanonicalInstrumentRef } from "./broker";

export type OrderSide = "buy" | "sell";
export type CanonicalOrderType = "market" | "limit" | "stop_market" | "stop_limit";
export type ProductType = "delivery" | "intraday" | "margin" | "other";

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
  | "reconciliation_required";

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
