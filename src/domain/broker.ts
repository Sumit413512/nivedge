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

export interface CanonicalInstrumentRef {
  market: "NSE" | "BSE" | "NFO" | "BFO" | "MCX" | "CDS" | "OTHER";
  symbol: string;
  instrumentId: string;
  brokerInstrumentId?: string;
}
