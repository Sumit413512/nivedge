import {
  indianOptionsUnderlyings,
  type IndianOptionsUnderlying
} from "../../domain/options-market-data";
import { requireNonEmptyText } from "../../domain/validation";
import type { CompleteOptionChainEvidence } from "./complete-chain-metrics";

export const optionChainProviderCapabilityContractVersion =
  "nivedge-option-chain-provider-capabilities/v1" as const;

export const completeOptionChainEvidenceContractVersion =
  "nivedge-complete-option-chain-evidence/v1" as const;

export type OptionChainCoverageCapability =
  | {
      readonly mode: "partial_or_unknown";
    }
  | {
      readonly mode: "complete_evidence";
      readonly evidenceContractVersion: typeof completeOptionChainEvidenceContractVersion;
      /**
       * Must equal the `coverageReference` carried by every complete-chain
       * evidence object accepted under this reviewed capability.
       */
      readonly coverageReference: string;
      /**
       * Underlyings for which the reviewed provider semantics can genuinely
       * prove the full tradable strike set for an exact expiry/observation.
       */
      readonly underlyings: readonly IndianOptionsUnderlying[];
    };

/**
 * Static capability metadata owned by NIVEDGE configuration/review, not by a
 * transient market-data response.
 *
 * The type name is intentional: callers should construct this only from a
 * reviewed provider integration record. Runtime validation still fails closed
 * on unknown contract versions or malformed coverage declarations.
 */
export interface ReviewedOptionChainProviderCapabilities {
  readonly contractVersion: typeof optionChainProviderCapabilityContractVersion;
  readonly providerReference: string;
  readonly reviewReference: string;
  readonly coverage: OptionChainCoverageCapability;
}

function requireSupportedUnderlyings(
  input: readonly IndianOptionsUnderlying[]
): readonly IndianOptionsUnderlying[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new TypeError(
      "Complete Option Chain coverage capability must include at least one supported underlying."
    );
  }

  const seen = new Set<string>();
  const normalized = input.map((underlying, index) => {
    if (
      !(indianOptionsUnderlyings as readonly string[]).includes(
        underlying
      )
    ) {
      throw new TypeError(
        `coverage.underlyings[${index}] is not supported by the Indian Options contract.`
      );
    }
    if (seen.has(underlying)) {
      throw new TypeError(
        `Duplicate coverage underlying ${underlying} is not allowed.`
      );
    }
    seen.add(underlying);
    return underlying;
  });

  return normalized;
}

export function validateReviewedOptionChainProviderCapabilities(
  input: ReviewedOptionChainProviderCapabilities
): ReviewedOptionChainProviderCapabilities {
  if (
    input.contractVersion !==
    optionChainProviderCapabilityContractVersion
  ) {
    throw new TypeError(
      "Option Chain provider capability contract version is not supported."
    );
  }

  const providerReference = requireNonEmptyText(
    input.providerReference,
    "providerReference"
  );
  const reviewReference = requireNonEmptyText(
    input.reviewReference,
    "reviewReference"
  );

  if (input.coverage.mode === "partial_or_unknown") {
    return {
      contractVersion: optionChainProviderCapabilityContractVersion,
      providerReference,
      reviewReference,
      coverage: {
        mode: "partial_or_unknown"
      }
    };
  }

  if (input.coverage.mode !== "complete_evidence") {
    throw new TypeError(
      "Option Chain provider coverage capability mode is not supported."
    );
  }
  if (
    input.coverage.evidenceContractVersion !==
    completeOptionChainEvidenceContractVersion
  ) {
    throw new TypeError(
      "Complete Option Chain evidence contract version is not supported."
    );
  }

  return {
    contractVersion: optionChainProviderCapabilityContractVersion,
    providerReference,
    reviewReference,
    coverage: {
      mode: "complete_evidence",
      evidenceContractVersion:
        completeOptionChainEvidenceContractVersion,
      coverageReference: requireNonEmptyText(
        input.coverage.coverageReference,
        "coverage.coverageReference"
      ),
      underlyings: requireSupportedUnderlyings(
        input.coverage.underlyings
      )
    }
  };
}

/**
 * Enforces that complete-chain evidence is backed by separately supplied,
 * reviewed and versioned provider capability metadata.
 *
 * This does not validate the evidence against a particular observation; that
 * remains the responsibility of `validateCompleteOptionChainEvidence`. It only
 * establishes that NIVEDGE configuration has approved this provider/reference
 * to assert complete coverage for the requested underlying under the known
 * evidence contract.
 */
export function requireReviewedCompleteCoverageCapability(
  capabilities: ReviewedOptionChainProviderCapabilities | null,
  underlying: IndianOptionsUnderlying,
  evidence: CompleteOptionChainEvidence
): ReviewedOptionChainProviderCapabilities {
  if (capabilities === null) {
    throw new TypeError(
      "Complete Option Chain evidence requires reviewed provider coverage capability metadata."
    );
  }

  const normalized =
    validateReviewedOptionChainProviderCapabilities(capabilities);
  if (normalized.coverage.mode !== "complete_evidence") {
    throw new TypeError(
      "Provider coverage capability does not allow complete Option Chain evidence."
    );
  }
  if (!normalized.coverage.underlyings.includes(underlying)) {
    throw new TypeError(
      "Provider complete-coverage capability does not include this underlying."
    );
  }
  if (
    evidence.coverageReference !==
    normalized.coverage.coverageReference
  ) {
    throw new TypeError(
      "Option Chain evidence coverage reference does not match the reviewed provider capability."
    );
  }

  return normalized;
}
