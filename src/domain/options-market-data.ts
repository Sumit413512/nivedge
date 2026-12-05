import {
  createMarketDataFreshnessPolicy,
  type MarketDataFreshnessPolicy,
  type MarketQuoteFreshnessStatus
} from "./market-data";
import {
  iso8601TimestampMs,
  requireIsoDate,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export { requireIsoDate } from "./validation";

export const indianOptionsUnderlyings = [
  "NIFTY",
  "BANKNIFTY",
  "FINNIFTY"
] as const;

export type IndianOptionsUnderlying =
  (typeof indianOptionsUnderlyings)[number];

export const maxOptionChainStrikes = 1024;

export interface OptionChainLegObservation {
  readonly ltp: number | null;
  readonly bid: number | null;
  readonly ask: number | null;
  readonly volume: number | null;
  readonly openInterest: number | null;
  readonly changeInOpenInterest: number | null;
  readonly impliedVolatility: number | null;
  readonly delta: number | null;
  readonly gamma: number | null;
  readonly theta: number | null;
  readonly vega: number | null;
}

export interface OptionChainStrikeObservation {
  readonly strike: number;
  readonly call: OptionChainLegObservation;
  readonly put: OptionChainLegObservation;
}

export interface OptionChainObservation {
  readonly underlying: IndianOptionsUnderlying;
  readonly exchange: "NSE";
  readonly segment: "NFO";
  readonly expiry: string;
  readonly underlyingPrice: number;
  readonly indiaVix: number | null;
  readonly sourceReference: string;
  readonly sourceLabel: string;
  readonly observedAt: string;
  readonly receivedAt: string;
  readonly strikes: readonly OptionChainStrikeObservation[];
}

export interface OptionChainFreshnessEvaluation {
  readonly status: MarketQuoteFreshnessStatus;
  readonly observation: OptionChainObservation;
  readonly evaluatedAt: string;
  readonly ageMs: number;
  readonly policy: MarketDataFreshnessPolicy;
}

export interface FreshOptionChainPermit {
  readonly observation: OptionChainObservation;
  readonly evaluatedAt: string;
  readonly ageMs: number;
  readonly policyReference: string;
  readonly maxAgeMs: number;
  readonly maxFutureSkewMs: number;
}

function requireUnderlying(
  value: IndianOptionsUnderlying
): IndianOptionsUnderlying {
  if (!(indianOptionsUnderlyings as readonly string[]).includes(value)) {
    throw new TypeError("underlying is not supported for the Indian Options workspace.");
  }
  return value;
}

function requirePositiveFinite(
  value: number,
  name: string
): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} must be a finite number greater than zero.`);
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

function requireOptionalNonNegativeFinite(
  value: number | null,
  name: string
): number | null {
  if (value === null) return null;
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError(`${name} must be a finite number greater than or equal to zero.`);
  }
  return value;
}

function requireOptionalFinite(
  value: number | null,
  name: string
): number | null {
  if (value === null) return null;
  if (!Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number.`);
  }
  return value;
}

function requireOptionalNonNegativeSafeInteger(
  value: number | null,
  name: string
): number | null {
  if (value === null) return null;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${name} must be a non-negative safe integer.`);
  }
  return value;
}

function requireOptionalSafeInteger(
  value: number | null,
  name: string
): number | null {
  if (value === null) return null;
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`${name} must be a safe integer.`);
  }
  return value;
}

function validateLeg(
  input: OptionChainLegObservation,
  name: string
): OptionChainLegObservation {
  const ltp = requireOptionalPositiveFinite(input.ltp, `${name}.ltp`);
  const bid = requireOptionalPositiveFinite(input.bid, `${name}.bid`);
  const ask = requireOptionalPositiveFinite(input.ask, `${name}.ask`);
  if (bid !== null && ask !== null && bid > ask) {
    throw new TypeError(`${name}.bid cannot be greater than ${name}.ask.`);
  }

  const delta = requireOptionalFinite(input.delta, `${name}.delta`);
  if (delta !== null && (delta < -1 || delta > 1)) {
    throw new TypeError(`${name}.delta must be between -1 and 1.`);
  }

  return {
    ltp,
    bid,
    ask,
    volume: requireOptionalNonNegativeSafeInteger(
      input.volume,
      `${name}.volume`
    ),
    openInterest: requireOptionalNonNegativeSafeInteger(
      input.openInterest,
      `${name}.openInterest`
    ),
    changeInOpenInterest: requireOptionalSafeInteger(
      input.changeInOpenInterest,
      `${name}.changeInOpenInterest`
    ),
    impliedVolatility: requireOptionalNonNegativeFinite(
      input.impliedVolatility,
      `${name}.impliedVolatility`
    ),
    delta,
    gamma: requireOptionalFinite(input.gamma, `${name}.gamma`),
    theta: requireOptionalFinite(input.theta, `${name}.theta`),
    vega: requireOptionalFinite(input.vega, `${name}.vega`)
  };
}

export function validateOptionChainObservation(
  input: OptionChainObservation
): OptionChainObservation {
  const underlying = requireUnderlying(input.underlying);
  if (input.exchange !== "NSE") {
    throw new TypeError("exchange must be NSE for the current Indian Options contract.");
  }
  if (input.segment !== "NFO") {
    throw new TypeError("segment must be NFO for the current Indian Options contract.");
  }

  const expiry = requireIsoDate(input.expiry, "expiry");
  const underlyingPrice = requirePositiveFinite(
    input.underlyingPrice,
    "underlyingPrice"
  );
  const indiaVix = requireOptionalNonNegativeFinite(
    input.indiaVix,
    "indiaVix"
  );
  const sourceReference = requireNonEmptyText(
    input.sourceReference,
    "sourceReference"
  );
  const sourceLabel = requireNonEmptyText(
    input.sourceLabel,
    "sourceLabel"
  );
  const observedAt = requireIso8601Timestamp(
    input.observedAt,
    "observedAt"
  );
  const receivedAt = requireIso8601Timestamp(
    input.receivedAt,
    "receivedAt"
  );

  if (
    iso8601TimestampMs(receivedAt, "receivedAt") <
    iso8601TimestampMs(observedAt, "observedAt")
  ) {
    throw new TypeError("receivedAt cannot be earlier than observedAt.");
  }

  if (!Array.isArray(input.strikes)) {
    throw new TypeError("strikes must be an array.");
  }
  if (input.strikes.length === 0) {
    throw new TypeError(
      "strikes must contain at least one option strike."
    );
  }
  if (input.strikes.length > maxOptionChainStrikes) {
    throw new RangeError(
      `strikes exceeds the bounded option-chain limit of ${maxOptionChainStrikes}.`
    );
  }

  const seen = new Set<number>();
  const strikes = input.strikes.map((row, index) => {
    const strike = requirePositiveFinite(
      row.strike,
      `strikes[${index}].strike`
    );
    if (seen.has(strike)) {
      throw new TypeError(`Duplicate option strike ${strike} is not allowed.`);
    }
    seen.add(strike);

    return {
      strike,
      call: validateLeg(row.call, `strikes[${index}].call`),
      put: validateLeg(row.put, `strikes[${index}].put`)
    };
  });

  strikes.sort((left, right) => left.strike - right.strike);

  return {
    underlying,
    exchange: "NSE",
    segment: "NFO",
    expiry,
    underlyingPrice,
    indiaVix,
    sourceReference,
    sourceLabel,
    observedAt,
    receivedAt,
    strikes
  };
}

export function evaluateOptionChainFreshness(
  observationInput: OptionChainObservation,
  evaluatedAtInput: string,
  policyInput: MarketDataFreshnessPolicy
): OptionChainFreshnessEvaluation {
  const observation = validateOptionChainObservation(observationInput);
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
    observation.observedAt,
    "observation.observedAt"
  );
  const receivedAtMs = iso8601TimestampMs(
    observation.receivedAt,
    "observation.receivedAt"
  );
  const latestAllowed = evaluatedAtMs + policy.maxFutureSkewMs;

  if (
    observedAtMs > latestAllowed ||
    receivedAtMs > latestAllowed
  ) {
    return {
      status: "future",
      observation,
      evaluatedAt,
      ageMs: Math.max(0, evaluatedAtMs - observedAtMs),
      policy
    };
  }

  const ageMs = Math.max(0, evaluatedAtMs - observedAtMs);
  return {
    status: ageMs > policy.maxAgeMs ? "stale" : "fresh",
    observation,
    evaluatedAt,
    ageMs,
    policy
  };
}

export function requireFreshOptionChain(
  observation: OptionChainObservation,
  evaluatedAt: string,
  policy: MarketDataFreshnessPolicy
): FreshOptionChainPermit {
  const evaluation = evaluateOptionChainFreshness(
    observation,
    evaluatedAt,
    policy
  );
  if (evaluation.status !== "fresh") {
    throw new TypeError(
      evaluation.status === "stale"
        ? "Option Chain data is older than the allowed freshness window."
        : "Option Chain data timestamp is too far in the future."
    );
  }

  return {
    observation: evaluation.observation,
    evaluatedAt: evaluation.evaluatedAt,
    ageMs: evaluation.ageMs,
    policyReference: evaluation.policy.policyReference,
    maxAgeMs: evaluation.policy.maxAgeMs,
    maxFutureSkewMs: evaluation.policy.maxFutureSkewMs
  };
}
