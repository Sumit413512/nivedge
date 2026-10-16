import {
  evaluateOptionChainFreshness,
  indianOptionsUnderlyings,
  requireIsoDate,
  type FreshOptionChainPermit,
  type IndianOptionsUnderlying,
  type OptionChainFreshnessEvaluation,
  type OptionChainObservation
} from "../../domain/options-market-data";
import type { MarketDataFreshnessPolicy } from "../../domain/market-data";
import {
  validateCompleteOptionChainEvidence,
  type CompleteOptionChainEvidence
} from "./complete-chain-metrics";
import {
  requireReviewedCompleteCoverageCapability,
  validateReviewedOptionChainProviderCapabilities,
  type ReviewedOptionChainProviderCapabilities
} from "./provider-capabilities";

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

/**
 * Atomic provider-neutral snapshot returned by an adapter that can optionally
 * prove complete strike coverage for the exact observation it just returned.
 *
 * `completenessEvidence: null` is the correct value for partial/unknown coverage.
 * An adapter must never synthesize evidence merely to unlock chain-wide metrics.
 */
export interface OptionChainProviderSnapshot {
  readonly observation: OptionChainObservation;
  readonly completenessEvidence: CompleteOptionChainEvidence | null;
}

export interface OptionChainSnapshotProvider {
  readOptionChainSnapshot(
    request: OptionChainReadRequest
  ): Promise<OptionChainProviderSnapshot | null>;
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

export interface FreshOptionChainSnapshotReadResult {
  readonly status: "fresh";
  readonly permit: FreshOptionChainPermit;
  readonly completenessEvidence: CompleteOptionChainEvidence | null;
  /**
   * Normalized static capability metadata supplied separately from the provider
   * response. null means no reviewed provider capability record was supplied.
   */
  readonly providerCapabilities: ReviewedOptionChainProviderCapabilities | null;
}

export type OptionChainSnapshotReadResult =
  | FreshOptionChainSnapshotReadResult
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

function requireObservationMatchesRequest(
  observation: OptionChainObservation,
  request: OptionChainReadRequest
): void {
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
}

function createFreshPermit(
  evaluation: OptionChainFreshnessEvaluation
): FreshOptionChainPermit {
  if (evaluation.status !== "fresh") {
    throw new TypeError(
      "Fresh Option Chain permit requires a fresh evaluation."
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

function createNonFreshResult(
  evaluation: OptionChainFreshnessEvaluation
): Extract<OptionChainReadResult, { readonly status: "stale" | "future" }> {
  if (evaluation.status === "fresh") {
    throw new TypeError(
      "Non-fresh Option Chain result cannot be created from a fresh evaluation."
    );
  }

  return {
    status: evaluation.status,
    observation: evaluation.observation,
    ageMs: evaluation.ageMs,
    policyReference: evaluation.policy.policyReference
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

  requireObservationMatchesRequest(observation, request);

  const evaluation = evaluateOptionChainFreshness(
    observation,
    evaluatedAt,
    policy
  );

  if (evaluation.status !== "fresh") {
    return createNonFreshResult(evaluation);
  }

  return {
    status: "fresh",
    permit: createFreshPermit(evaluation)
  };
}

/**
 * Reads one atomic provider snapshot containing the Option Chain observation and
 * optional complete-chain evidence from the same adapter call.
 *
 * Reviewed capability metadata is supplied separately from the transient
 * provider response. This prevents a provider response from self-authorizing its
 * own completeness claim. When no capability metadata is supplied, the provider
 * may still return a fresh partial/unknown snapshot, but any completeness evidence
 * is rejected.
 *
 * Freshness and completeness remain independent facts:
 * - fresh + null evidence is a valid partial/unknown-coverage snapshot;
 * - fresh + reviewed, versioned capability + valid evidence can later unlock
 *   completeness-gated workspace metrics;
 * - stale/future data never carries completeness into a fresh workspace permit;
 * - malformed/mismatched evidence is rejected even when the observation itself
 *   is structurally valid.
 *
 * No vendor transport, credential, persistence, broker execution, retry or
 * polling behavior is implemented here.
 */
export async function readFreshOptionChainSnapshot(
  provider: OptionChainSnapshotProvider,
  requestInput: OptionChainReadRequest,
  evaluatedAt: string,
  policy: MarketDataFreshnessPolicy,
  capabilitiesInput: ReviewedOptionChainProviderCapabilities | null = null
): Promise<OptionChainSnapshotReadResult> {
  const request = normalizeRequest(requestInput);
  const providerCapabilities =
    capabilitiesInput === null
      ? null
      : validateReviewedOptionChainProviderCapabilities(
          capabilitiesInput
        );
  const snapshot = await provider.readOptionChainSnapshot(request);

  if (snapshot === null) {
    return { status: "unavailable" };
  }

  requireObservationMatchesRequest(snapshot.observation, request);

  const evaluation = evaluateOptionChainFreshness(
    snapshot.observation,
    evaluatedAt,
    policy
  );
  let completenessEvidence: CompleteOptionChainEvidence | null = null;
  if (snapshot.completenessEvidence !== null) {
    requireReviewedCompleteCoverageCapability(
      providerCapabilities,
      evaluation.observation.underlying,
      snapshot.completenessEvidence
    );
    completenessEvidence = validateCompleteOptionChainEvidence(
      snapshot.completenessEvidence,
      evaluation.observation
    );
  }

  if (evaluation.status !== "fresh") {
    return createNonFreshResult(evaluation);
  }

  return {
    status: "fresh",
    permit: createFreshPermit(evaluation),
    completenessEvidence,
    providerCapabilities
  };
}
