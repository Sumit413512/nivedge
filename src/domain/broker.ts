export const brokerCapabilities = [
  "read_orders",
  "read_trades",
  "read_positions",
  "read_holdings",
  "order_place",
  "order_modify",
  "order_cancel",
  "postbacks",
  "websocket_orders",
  "market_quotes",
  "margin_estimate",
  "sandbox",
  "static_ip_required",
  "algo_registration_metadata_required"
] as const;

export type BrokerCapability = (typeof brokerCapabilities)[number];

export type BrokerConnectionStatus =
  | "pending_authorization"
  | "active"
  | "degraded"
  | "reauthorization_required"
  | "revoked"
  | "disconnected";

export interface BrokerConnectionSummary {
  id: string;
  brokerCode: string;
  status: BrokerConnectionStatus;
  capabilities: readonly BrokerCapability[];
  lastSuccessfulSyncAt?: string;
  requiresReauthorization: boolean;
}

export const canonicalInstrumentMarkets = [
  "NSE",
  "BSE",
  "NFO",
  "BFO",
  "MCX",
  "CDS",
  "OTHER"
] as const;

export type CanonicalInstrumentMarket = (typeof canonicalInstrumentMarkets)[number];

export interface CanonicalInstrumentRef {
  market: CanonicalInstrumentMarket;
  symbol: string;
  instrumentId: string;
  brokerInstrumentId?: string;
}

function requireInstrumentText(value: string, name: string): string {
  const normalized = value.trim();
  if (!normalized) throw new TypeError(`${name} is required.`);
  return normalized;
}

/**
 * Validates and normalizes the provider-neutral instrument identity used by
 * paper and live execution flows. Provider-specific lot/tick constraints remain
 * the responsibility of the selected broker adapter and pre-trade policy.
 */
export function createCanonicalInstrumentRef(
  input: CanonicalInstrumentRef
): CanonicalInstrumentRef {
  if (!(canonicalInstrumentMarkets as readonly string[]).includes(input.market)) {
    throw new TypeError("instrument.market is not supported by the canonical market set.");
  }

  const brokerInstrumentId =
    input.brokerInstrumentId === undefined
      ? undefined
      : requireInstrumentText(input.brokerInstrumentId, "instrument.brokerInstrumentId");

  return {
    ...input,
    symbol: requireInstrumentText(input.symbol, "instrument.symbol"),
    instrumentId: requireInstrumentText(input.instrumentId, "instrument.instrumentId"),
    ...(brokerInstrumentId === undefined ? {} : { brokerInstrumentId })
  };
}
