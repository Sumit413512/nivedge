import {
  createCanonicalInstrumentRef,
  type CanonicalInstrumentRef
} from "../../domain/broker";
import {
  createMarketDataFreshnessPolicy,
  evaluateMarketQuoteFreshness,
  sameCanonicalInstrumentRef,
  type FreshMarketQuotePermit,
  type MarketDataFreshnessPolicy,
  type MarketQuoteObservation
} from "../../domain/market-data";

export interface MarketQuoteProvider {
  readQuote(
    instrument: CanonicalInstrumentRef
  ): Promise<MarketQuoteObservation | null>;
}

export type MarketQuoteReadResult =
  | {
      readonly status: "fresh";
      readonly permit: FreshMarketQuotePermit;
    }
  | {
      readonly status: "stale" | "future";
      readonly observation: MarketQuoteObservation;
      readonly ageMs: number;
      readonly policyReference: string;
    }
  | {
      readonly status: "unavailable";
    };

export async function readFreshMarketQuote(
  provider: MarketQuoteProvider,
  instrumentInput: CanonicalInstrumentRef,
  evaluatedAt: string,
  policy: MarketDataFreshnessPolicy
): Promise<MarketQuoteReadResult> {
  const instrument = createCanonicalInstrumentRef(instrumentInput);
  const freshnessPolicy = createMarketDataFreshnessPolicy(policy);
  const observation = await provider.readQuote({ ...instrument });

  if (observation === null) {
    return { status: "unavailable" };
  }

  if (!sameCanonicalInstrumentRef(observation.instrument, instrument)) {
    throw new TypeError(
      "Market quote provider returned a different instrument than requested."
    );
  }

  const evaluation = evaluateMarketQuoteFreshness(
    observation,
    evaluatedAt,
    freshnessPolicy
  );

  if (evaluation.status !== "fresh") {
    return {
      status: evaluation.status,
      observation: evaluation.quote,
      ageMs: evaluation.ageMs,
      policyReference: evaluation.policy.policyReference
    };
  }

  return {
    status: "fresh",
    permit: {
      quote: evaluation.quote,
      evaluatedAt: evaluation.evaluatedAt,
      ageMs: evaluation.ageMs,
      policyReference: evaluation.policy.policyReference,
      maxAgeMs: evaluation.policy.maxAgeMs,
      maxFutureSkewMs: evaluation.policy.maxFutureSkewMs
    }
  };
}
