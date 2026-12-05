import { requireIsoDate, requireNonEmptyText } from "./validation";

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

export const brokerConnectionStatuses = [
  "pending_authorization",
  "active",
  "degraded",
  "reauthorization_required",
  "revoked",
  "disconnected",
] as const;

export type BrokerConnectionStatus =
  (typeof brokerConnectionStatuses)[number];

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

export const canonicalOptionSides = ["call", "put"] as const;
export type CanonicalOptionSide = (typeof canonicalOptionSides)[number];

export interface CanonicalOptionContractRef {
  readonly kind: "option";
  readonly underlying: string;
  readonly expiry: string;
  readonly strike: number;
  readonly optionSide: CanonicalOptionSide;
}

export interface CanonicalInstrumentRef {
  readonly market: CanonicalInstrumentMarket;
  readonly symbol: string;
  readonly instrumentId: string;
  readonly brokerInstrumentId?: string;
  readonly optionContract?: CanonicalOptionContractRef;
}

function createCanonicalOptionContractRef(
  input: CanonicalOptionContractRef,
  market: CanonicalInstrumentMarket
): CanonicalOptionContractRef {
  if (input.kind !== "option") {
    throw new TypeError("instrument.optionContract.kind must be option.");
  }
  if (market !== "NFO" && market !== "BFO") {
    throw new TypeError("instrument.optionContract requires an options market.");
  }
  if (!(canonicalOptionSides as readonly string[]).includes(input.optionSide)) {
    throw new TypeError("instrument.optionContract.optionSide must be call or put.");
  }
  if (!Number.isFinite(input.strike) || input.strike <= 0) {
    throw new TypeError("instrument.optionContract.strike must be a positive finite number.");
  }

  return {
    kind: "option",
    underlying: requireNonEmptyText(
      input.underlying,
      "instrument.optionContract.underlying"
    ),
    expiry: requireIsoDate(
      input.expiry,
      "instrument.optionContract.expiry"
    ),
    strike: input.strike,
    optionSide: input.optionSide
  };
}

function sameOptionContract(
  left: CanonicalOptionContractRef | undefined,
  right: CanonicalOptionContractRef | undefined
): boolean {
  if (left === undefined || right === undefined) return left === right;
  return (
    left.kind === right.kind &&
    left.underlying === right.underlying &&
    left.expiry === right.expiry &&
    left.strike === right.strike &&
    left.optionSide === right.optionSide
  );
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
      : requireNonEmptyText(input.brokerInstrumentId, "instrument.brokerInstrumentId");
  const optionContract =
    input.optionContract === undefined
      ? undefined
      : createCanonicalOptionContractRef(input.optionContract, input.market);

  return {
    ...input,
    symbol: requireNonEmptyText(input.symbol, "instrument.symbol"),
    instrumentId: requireNonEmptyText(input.instrumentId, "instrument.instrumentId"),
    ...(brokerInstrumentId === undefined ? {} : { brokerInstrumentId }),
    ...(optionContract === undefined ? {} : { optionContract })
  };
}

export function sameCanonicalInstrumentIdentity(
  leftInput: CanonicalInstrumentRef,
  rightInput: CanonicalInstrumentRef
): boolean {
  const left = createCanonicalInstrumentRef(leftInput);
  const right = createCanonicalInstrumentRef(rightInput);
  return (
    left.market === right.market &&
    left.symbol === right.symbol &&
    left.instrumentId === right.instrumentId &&
    left.brokerInstrumentId === right.brokerInstrumentId &&
    sameOptionContract(left.optionContract, right.optionContract)
  );
}
