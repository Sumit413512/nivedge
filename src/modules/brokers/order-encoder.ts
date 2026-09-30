import {
  createCanonicalOrderDraft,
  type CanonicalOrderDraft
} from "../../domain/execution";
import type { ExecutionSubmissionCommand } from "../../domain/execution-submission";
import { requireNonEmptyText } from "../../domain/validation";
import type { BrokerProviderCode } from "./provider-policy";

export type ProviderOrderEncodingContext =
  | {
      readonly providerCode: "upstox";
    }
  | {
      readonly providerCode: "zerodha_kite";
    }
  | {
      readonly providerCode: "dhanhq_partner";
      readonly dhanClientId: string;
      readonly correlationId?: string;
    };

export interface UpstoxPlaceOrderBody {
  readonly quantity: number;
  readonly product: string;
  readonly validity: string;
  readonly price: number;
  readonly instrument_token: string;
  readonly order_type: string;
  readonly transaction_type: "BUY" | "SELL";
  readonly disclosed_quantity: 0;
  readonly trigger_price: number;
}

export interface ZerodhaPlaceOrderBody {
  readonly tradingsymbol: string;
  readonly exchange: string;
  readonly transaction_type: "BUY" | "SELL";
  readonly order_type: string;
  readonly quantity: number;
  readonly product: string;
  readonly validity: string;
  readonly price: number;
  readonly trigger_price?: number;
  readonly disclosed_quantity: 0;
}

export interface DhanPlaceOrderBody {
  readonly dhanClientId: string;
  readonly transactionType: "BUY" | "SELL";
  readonly exchangeSegment: string;
  readonly productType: string;
  readonly orderType: string;
  readonly validity: string;
  readonly securityId: string;
  readonly quantity: number;
  readonly disclosedQuantity: 0;
  readonly price: number;
  readonly triggerPrice: number;
  readonly afterMarketOrder: false;
  readonly correlationId?: string;
}

export type EncodedProviderOrderRequest =
  | {
      readonly providerCode: "upstox";
      readonly method: "POST";
      readonly path: "/v3/order/place";
      readonly contentType: "application/json";
      readonly body: UpstoxPlaceOrderBody;
    }
  | {
      readonly providerCode: "zerodha_kite";
      readonly method: "POST";
      readonly path: "/orders/regular";
      readonly contentType: "application/x-www-form-urlencoded";
      readonly body: ZerodhaPlaceOrderBody;
    }
  | {
      readonly providerCode: "dhanhq_partner";
      readonly method: "POST";
      readonly path: "/v2/orders";
      readonly contentType: "application/json";
      readonly body: DhanPlaceOrderBody;
    };

function requireProviderCode(
  command: ExecutionSubmissionCommand,
  context: ProviderOrderEncodingContext
): BrokerProviderCode {
  const commandProvider = requireNonEmptyText(
    command.providerCode,
    "command.providerCode"
  ) as BrokerProviderCode;

  if (commandProvider !== context.providerCode) {
    throw new TypeError(
      "Provider order encoding context does not match command.providerCode."
    );
  }

  if (
    commandProvider !== "upstox" &&
    commandProvider !== "zerodha_kite" &&
    commandProvider !== "dhanhq_partner"
  ) {
    throw new TypeError("command.providerCode is not a supported broker provider.");
  }

  return commandProvider;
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

function requireLiveEncodedOrder(
  order: CanonicalOrderDraft
): CanonicalOrderDraft {
  const normalized = createCanonicalOrderDraft(order);

  if (
    normalized.orderType !== "limit" &&
    normalized.orderType !== "stop_limit"
  ) {
    throw new TypeError(
      "Provider order encoder currently permits only limit and stop_limit orders; market-protection semantics are not yet modeled."
    );
  }

  return normalized;
}

function transactionType(order: CanonicalOrderDraft): "BUY" | "SELL" {
  return order.side === "buy" ? "BUY" : "SELL";
}

function requireCompatibilityBinding(
  command: ExecutionSubmissionCommand
): void {
  requireNonEmptyText(
    command.providerCompatibilityReference,
    "command.providerCompatibilityReference"
  );
  requireNonEmptyText(
    command.providerCompatibilityPolicyReference,
    "command.providerCompatibilityPolicyReference"
  );
  requireNonEmptyText(
    command.providerInstrumentEvidenceReference,
    "command.providerInstrumentEvidenceReference"
  );
  requireNonEmptyText(
    command.providerInstrumentReference,
    "command.providerInstrumentReference"
  );
  requireNonEmptyText(
    command.providerOrderTypeCode,
    "command.providerOrderTypeCode"
  );
  requireNonEmptyText(
    command.providerProductCode,
    "command.providerProductCode"
  );
  requireNonEmptyText(
    command.providerValidityCode,
    "command.providerValidityCode"
  );
  requirePositiveSafeInteger(command.providerQuantityStep, "command.providerQuantityStep");

  if (command.order.quantity % command.providerQuantityStep !== 0) {
    throw new TypeError(
      "command.order.quantity is not aligned to command.providerQuantityStep."
    );
  }

  if (command.providerTickSize !== undefined) {
    requirePositiveFinite(command.providerTickSize, "command.providerTickSize");
  }
}

function requirePriceEncoding(
  order: CanonicalOrderDraft,
  providerOrderTypeCode: string
): {
  readonly price: number;
  readonly triggerPrice: number;
} {
  if (order.orderType === "limit") {
    return {
      price: requirePositiveFinite(order.limitPrice!, "order.limitPrice"),
      triggerPrice: 0
    };
  }

  if (order.orderType === "stop_limit") {
    return {
      price: requirePositiveFinite(order.limitPrice!, "order.limitPrice"),
      triggerPrice: requirePositiveFinite(
        order.triggerPrice!,
        "order.triggerPrice"
      )
    };
  }

  throw new TypeError(
    `Provider order type ${providerOrderTypeCode} is not live-enabled by the encoder.`
  );
}

function requireDhanCorrelationId(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const normalized = requireNonEmptyText(value, "context.correlationId");
  if (normalized.length > 30) {
    throw new TypeError("context.correlationId must be at most 30 characters.");
  }
  if (!/^[A-Za-z0-9_-]+$/.test(normalized)) {
    throw new TypeError(
      "context.correlationId must contain only letters, numbers, underscore or hyphen."
    );
  }
  return normalized;
}

/**
 * Converts an already safety-authorized, provider-compatible Nivedge command
 * into the exact provider request shape. This module performs no HTTP calls,
 * reads no credentials and cannot create an order by itself.
 */
export function encodeProviderOrderRequest(
  command: ExecutionSubmissionCommand,
  context: ProviderOrderEncodingContext
): EncodedProviderOrderRequest {
  const providerCode = requireProviderCode(command, context);
  requireCompatibilityBinding(command);

  const order = requireLiveEncodedOrder(command.order);
  const side = transactionType(order);
  const { price, triggerPrice } = requirePriceEncoding(
    order,
    command.providerOrderTypeCode
  );

  switch (providerCode) {
    case "upstox":
      return {
        providerCode,
        method: "POST",
        path: "/v3/order/place",
        contentType: "application/json",
        body: {
          quantity: order.quantity,
          product: requireNonEmptyText(
            command.providerProductCode,
            "command.providerProductCode"
          ),
          validity: requireNonEmptyText(
            command.providerValidityCode,
            "command.providerValidityCode"
          ),
          price,
          instrument_token: requireNonEmptyText(
            command.providerInstrumentReference,
            "command.providerInstrumentReference"
          ),
          order_type: requireNonEmptyText(
            command.providerOrderTypeCode,
            "command.providerOrderTypeCode"
          ),
          transaction_type: side,
          disclosed_quantity: 0,
          trigger_price: triggerPrice
        }
      };

    case "zerodha_kite":
      return {
        providerCode,
        method: "POST",
        path: "/orders/regular",
        contentType: "application/x-www-form-urlencoded",
        body: {
          tradingsymbol: requireNonEmptyText(
            command.providerInstrumentReference,
            "command.providerInstrumentReference"
          ),
          exchange: requireNonEmptyText(
            command.providerMarketCode ?? "",
            "command.providerMarketCode"
          ),
          transaction_type: side,
          order_type: requireNonEmptyText(
            command.providerOrderTypeCode,
            "command.providerOrderTypeCode"
          ),
          quantity: order.quantity,
          product: requireNonEmptyText(
            command.providerProductCode,
            "command.providerProductCode"
          ),
          validity: requireNonEmptyText(
            command.providerValidityCode,
            "command.providerValidityCode"
          ),
          price,
          ...(order.orderType === "stop_limit"
            ? { trigger_price: triggerPrice }
            : {}),
          disclosed_quantity: 0
        }
      };

    case "dhanhq_partner": {
      if (context.providerCode !== "dhanhq_partner") {
        throw new TypeError("Dhan encoding requires Dhan provider context.");
      }

      const dhanClientId = requireNonEmptyText(
        context.dhanClientId,
        "context.dhanClientId"
      );
      const correlationId = requireDhanCorrelationId(context.correlationId);

      return {
        providerCode,
        method: "POST",
        path: "/v2/orders",
        contentType: "application/json",
        body: {
          dhanClientId,
          transactionType: side,
          exchangeSegment: requireNonEmptyText(
            command.providerMarketCode ?? "",
            "command.providerMarketCode"
          ),
          productType: requireNonEmptyText(
            command.providerProductCode,
            "command.providerProductCode"
          ),
          orderType: requireNonEmptyText(
            command.providerOrderTypeCode,
            "command.providerOrderTypeCode"
          ),
          validity: requireNonEmptyText(
            command.providerValidityCode,
            "command.providerValidityCode"
          ),
          securityId: requireNonEmptyText(
            command.providerInstrumentReference,
            "command.providerInstrumentReference"
          ),
          quantity: order.quantity,
          disclosedQuantity: 0,
          price,
          triggerPrice,
          afterMarketOrder: false,
          ...(correlationId === undefined ? {} : { correlationId })
        }
      };
    }
  }
}
