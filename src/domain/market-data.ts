import {
  createCanonicalInstrumentRef,
  type CanonicalInstrumentRef
} from "./broker";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export interface MarketQuoteObservation {
  readonly instrument: CanonicalInstrumentRef;
  readonly sourceReference: string;
  readonly observedAt: string;
  readonly receivedAt: string;
  readonly lastPrice: number;
  readonly bid: number | null;
  readonly ask: number | null;
}

export interface MarketDataFreshnessPolicy {
  readonly policyReference: string;
  readonly maxAgeMs: number;
  readonly maxFutureSkewMs: number;
}

export type MarketQuoteFreshnessStatus =
  | "fresh"
  | "stale"
  | "future";

export interface MarketQuoteFreshnessEvaluation {
  readonly status: MarketQuoteFreshnessStatus;
  readonly quote: MarketQuoteObservation;
  readonly evaluatedAt: string;
  readonly ageMs: number;
  readonly policy: MarketDataFreshnessPolicy;
}

export interface FreshMarketQuotePermit {
  readonly quote: MarketQuoteObservation;
  readonly evaluatedAt: string;
  readonly ageMs: number;
  readonly policyReference: string;
  readonly maxAgeMs: number;
  readonly maxFutureSkewMs: number;
}

export class MarketDataFreshnessError extends Error {
  readonly code: "market_data_stale" | "market_data_from_future";
  readonly evaluation: MarketQuoteFreshnessEvaluation;

  constructor(
    code: MarketDataFreshnessError["code"],
    evaluation: MarketQuoteFreshnessEvaluation
  ) {
    super(
      code === "market_data_stale"
        ? "Market data is older than the allowed freshness window."
        : "Market data timestamp is too far in the future."
    );
    this.name = "MarketDataFreshnessError";
    this.code = code;
    this.evaluation = evaluation;
  }
}

function requirePositiveFinite(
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

function requireOptionalPositiveFinite(
  value: number | null,
  name: string
): number | null {
  if (value === null) return null;
  return requirePositiveFinite(value, name);
}

function requirePositiveSafeInteger(
  value: number,
  name: string
): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      `${name} must be a positive safe integer.`
    );
  }
  return value;
}

function requireNonNegativeSafeInteger(
  value: number,
  name: string
): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(
      `${name} must be a non-negative safe integer.`
    );
  }
  return value;
}

export function sameCanonicalInstrumentRef(
  leftInput: CanonicalInstrumentRef,
  rightInput: CanonicalInstrumentRef
): boolean {
  const left = createCanonicalInstrumentRef(leftInput);
  const right = createCanonicalInstrumentRef(rightInput);

  return (
    left.market === right.market &&
    left.symbol === right.symbol &&
    left.instrumentId === right.instrumentId &&
    left.brokerInstrumentId === right.brokerInstrumentId
  );
}

export function validateMarketQuoteObservation(
  input: MarketQuoteObservation
): MarketQuoteObservation {
  const instrument = createCanonicalInstrumentRef(input.instrument);
  const sourceReference = requireNonEmptyText(
    input.sourceReference,
    "sourceReference"
  );
  const observedAt = requireIso8601Timestamp(
    input.observedAt,
    "observedAt"
  );
  const receivedAt = requireIso8601Timestamp(
    input.receivedAt,
    "receivedAt"
  );
  const observedAtMs = iso8601TimestampMs(
    observedAt,
    "observedAt"
  );
  const receivedAtMs = iso8601TimestampMs(
    receivedAt,
    "receivedAt"
  );

  if (receivedAtMs < observedAtMs) {
    throw new TypeError(
      "receivedAt cannot be earlier than observedAt."
    );
  }

  const lastPrice = requirePositiveFinite(
    input.lastPrice,
    "lastPrice"
  );
  const bid = requireOptionalPositiveFinite(input.bid, "bid");
  const ask = requireOptionalPositiveFinite(input.ask, "ask");

  if (bid !== null && ask !== null && bid > ask) {
    throw new TypeError(
      "bid cannot be greater than ask."
    );
  }

  return {
    instrument,
    sourceReference,
    observedAt,
    receivedAt,
    lastPrice,
    bid,
    ask
  };
}

export function createMarketDataFreshnessPolicy(
  input: MarketDataFreshnessPolicy
): MarketDataFreshnessPolicy {
  return {
    policyReference: requireNonEmptyText(
      input.policyReference,
      "policyReference"
    ),
    maxAgeMs: requirePositiveSafeInteger(
      input.maxAgeMs,
      "maxAgeMs"
    ),
    maxFutureSkewMs: requireNonNegativeSafeInteger(
      input.maxFutureSkewMs,
      "maxFutureSkewMs"
    )
  };
}

export function evaluateMarketQuoteFreshness(
  quoteInput: MarketQuoteObservation,
  evaluatedAtInput: string,
  policyInput: MarketDataFreshnessPolicy
): MarketQuoteFreshnessEvaluation {
  const quote = validateMarketQuoteObservation(quoteInput);
  const evaluatedAt = requireIso8601Timestamp(
    evaluatedAtInput,
    "evaluatedAt"
  );
  const policy = createMarketDataFreshnessPolicy(policyInput);

  const evaluatedAtMs = iso8601TimestampMs(
    evaluatedAt,
    "evaluatedAt"
  );
  const observedAtMs = iso8601TimestampMs(
    quote.observedAt,
    "quote.observedAt"
  );
  const receivedAtMs = iso8601TimestampMs(
    quote.receivedAt,
    "quote.receivedAt"
  );
  const latestAllowedTimestamp =
    evaluatedAtMs + policy.maxFutureSkewMs;

  if (
    observedAtMs > latestAllowedTimestamp ||
    receivedAtMs > latestAllowedTimestamp
  ) {
    return {
      status: "future",
      quote,
      evaluatedAt,
      ageMs: Math.max(0, evaluatedAtMs - observedAtMs),
      policy
    };
  }

  const ageMs = Math.max(0, evaluatedAtMs - observedAtMs);

  return {
    status: ageMs > policy.maxAgeMs ? "stale" : "fresh",
    quote,
    evaluatedAt,
    ageMs,
    policy
  };
}

export function requireFreshMarketQuote(
  quote: MarketQuoteObservation,
  evaluatedAt: string,
  policy: MarketDataFreshnessPolicy
): FreshMarketQuotePermit {
  const evaluation = evaluateMarketQuoteFreshness(
    quote,
    evaluatedAt,
    policy
  );

  if (evaluation.status === "stale") {
    throw new MarketDataFreshnessError(
      "market_data_stale",
      evaluation
    );
  }
  if (evaluation.status === "future") {
    throw new MarketDataFreshnessError(
      "market_data_from_future",
      evaluation
    );
  }

  return {
    quote: evaluation.quote,
    evaluatedAt: evaluation.evaluatedAt,
    ageMs: evaluation.ageMs,
    policyReference: evaluation.policy.policyReference,
    maxAgeMs: evaluation.policy.maxAgeMs,
    maxFutureSkewMs: evaluation.policy.maxFutureSkewMs
  };
}

export function validateFreshMarketQuotePermit(
  input: FreshMarketQuotePermit
): FreshMarketQuotePermit {
  const policy = createMarketDataFreshnessPolicy({
    policyReference: input.policyReference,
    maxAgeMs: input.maxAgeMs,
    maxFutureSkewMs: input.maxFutureSkewMs
  });
  const evaluation = evaluateMarketQuoteFreshness(
    input.quote,
    input.evaluatedAt,
    policy
  );

  if (evaluation.status !== "fresh") {
    throw new TypeError(
      "Fresh market quote permit no longer satisfies its bound freshness policy."
    );
  }
  if (evaluation.ageMs !== input.ageMs) {
    throw new TypeError(
      "Fresh market quote permit ageMs does not match the validated quote age."
    );
  }

  return {
    quote: evaluation.quote,
    evaluatedAt: evaluation.evaluatedAt,
    ageMs: evaluation.ageMs,
    policyReference: evaluation.policy.policyReference,
    maxAgeMs: evaluation.policy.maxAgeMs,
    maxFutureSkewMs: evaluation.policy.maxFutureSkewMs
  };
}
