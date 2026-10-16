import {
  evaluateOptionChainFreshness,
  indianOptionsUnderlyings,
  requireIsoDate,
  type FreshOptionChainPermit,
  type IndianOptionsUnderlying,
  type OptionChainObservation
} from "../../domain/options-market-data";
import type { MarketDataFreshnessPolicy } from "../../domain/market-data";

export interface OptionChainReadRequest {
  readonly underlying: IndianOptionsUnderlying;
  /**
   * null asks the approved provider adapter for its nearest supported expiry.
   * A concrete expiry requires an exact expiry match in the returned chain.
   */
  readonly expiry: string | null;
}

export interface OptionChainProvider {
  readOptionChain(
    request: OptionChainReadRequest
  ): Promise<OptionChainObservation | null>;
}

export type OptionChainReadResult =
  | {
      readonly status: "fresh";
      readonly permit: FreshOptionChainPermit;
    }
  | {
      readonly status: "stale" | "future";
      readonly observation: OptionChainObservation;
      readonly ageMs: number;
      readonly policyReference: string;
    }
  | {
      readonly status: "unavailable";
    };

function normalizeRequest(
  request: OptionChainReadRequest
): OptionChainReadRequest {
  const underlying = request.underlying;
  if (!(indianOptionsUnderlyings as readonly string[]).includes(underlying)) {
    throw new TypeError(
      "Option Chain request underlying is not supported."
    );
  }

  return {
    underlying,
    expiry:
      request.expiry === null
        ? null
        : requireIsoDate(request.expiry, "request.expiry")
  };
}

/**
 * Reads exactly one Option Chain observation from an injected provider and
 * applies the shared NIVEDGE market-data freshness policy.
 *
 * This boundary contains no vendor HTTP implementation, credentials, retries,
 * polling, persistence or broker execution.
 */
export async function readFreshOptionChain(
  provider: OptionChainProvider,
  requestInput: OptionChainReadRequest,
  evaluatedAt: string,
  policy: MarketDataFreshnessPolicy
): Promise<OptionChainReadResult> {
  const request = normalizeRequest(requestInput);
  const observation = await provider.readOptionChain(request);

  if (observation === null) {
    return { status: "unavailable" };
  }

  if (observation.underlying !== request.underlying) {
    throw new TypeError(
      "Option Chain provider returned a different underlying than requested."
    );
  }

  if (
    request.expiry !== null &&
    observation.expiry !== request.expiry
  ) {
    throw new TypeError(
      "Option Chain provider returned a different expiry than requested."
    );
  }

  const evaluation = evaluateOptionChainFreshness(
    observation,
    evaluatedAt,
    policy
  );

  if (evaluation.status !== "fresh") {
    return {
      status: evaluation.status,
      observation: evaluation.observation,
      ageMs: evaluation.ageMs,
      policyReference: evaluation.policy.policyReference
    };
  }

  return {
    status: "fresh",
    permit: {
      observation: evaluation.observation,
      evaluatedAt: evaluation.evaluatedAt,
      ageMs: evaluation.ageMs,
      policyReference: evaluation.policy.policyReference,
      maxAgeMs: evaluation.policy.maxAgeMs,
      maxFutureSkewMs: evaluation.policy.maxFutureSkewMs
    }
  };
}
