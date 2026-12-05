import type { MarketDataFreshnessPolicy } from "../../domain/market-data";
import { requireNonEmptyText } from "../../domain/validation";
import type { OptionChainReadRequest } from "./provider";
import {
  bindActiveOptionChainSnapshotProvider,
  readFreshRegisteredOptionChainSnapshot,
  validateReviewedOptionChainProviderRegistration,
  type ActiveOptionChainProviderBinding,
  type IdentifiedOptionChainSnapshotProvider,
  type OptionChainRuntimeEnvironment,
  type OptionChainUsageSurface,
  type RegisteredOptionChainSnapshotReadResult,
  type ReviewedOptionChainProviderRegistration
} from "./provider-registration";

export const optionChainProviderRegistryContractVersion =
  "nivedge-option-chain-provider-registry/v2" as const;

/**
 * Static NIVEDGE-owned registry metadata for reviewed Option Chain provider
 * registrations.
 *
 * The registry contains no URLs, credentials, SDK clients, secrets, retry rules,
 * fallback ordering or vendor-specific transport configuration. An empty registry
 * is valid and represents a deliberately disconnected runtime configuration.
 */
export interface ReviewedOptionChainProviderRegistry {
  readonly contractVersion: typeof optionChainProviderRegistryContractVersion;
  readonly registryReference: string;
  readonly registrations: readonly ReviewedOptionChainProviderRegistration[];
}

/**
 * Runtime selection is always explicit. NIVEDGE does not infer a default provider
 * and this contract intentionally contains no fallback provider list.
 */
export interface OptionChainProviderSelection {
  readonly providerReference: string;
  readonly environment: OptionChainRuntimeEnvironment;
  readonly usageSurface: OptionChainUsageSurface;
}

export interface ResolvedOptionChainProviderSelection {
  readonly registryReference: string;
  readonly binding: ActiveOptionChainProviderBinding;
}

export interface RegistryOptionChainSnapshotReadResult
  extends RegisteredOptionChainSnapshotReadResult {
  readonly registryReference: string;
}

export function validateReviewedOptionChainProviderRegistry(
  input: ReviewedOptionChainProviderRegistry
): ReviewedOptionChainProviderRegistry {
  if (input.contractVersion !== optionChainProviderRegistryContractVersion) {
    throw new TypeError(
      "Option Chain provider registry contract version is not supported."
    );
  }

  const registryReference = requireNonEmptyText(
    input.registryReference,
    "registryReference"
  );

  if (!Array.isArray(input.registrations)) {
    throw new TypeError(
      "Option Chain provider registry registrations must be an array."
    );
  }

  const registrationReferences = new Set<string>();
  const providerReferences = new Set<string>();
  const registrations = input.registrations.map((registration, index) => {
    const normalized = validateReviewedOptionChainProviderRegistration(
      registration
    );

    if (registrationReferences.has(normalized.registrationReference)) {
      throw new TypeError(
        `Duplicate Option Chain provider registration reference ${normalized.registrationReference} is not allowed.`
      );
    }
    if (providerReferences.has(normalized.providerReference)) {
      throw new TypeError(
        `Duplicate Option Chain provider reference ${normalized.providerReference} is not allowed in one registry.`
      );
    }

    registrationReferences.add(normalized.registrationReference);
    providerReferences.add(normalized.providerReference);

    if (normalized.registrationReference.length === 0) {
      throw new TypeError(
        `registrations[${index}] must have a registration reference.`
      );
    }

    return normalized;
  });

  return {
    contractVersion: optionChainProviderRegistryContractVersion,
    registryReference,
    registrations
  };
}

function validateIdentifiedProviders(
  identifiedProvidersInput: readonly IdentifiedOptionChainSnapshotProvider[]
): readonly IdentifiedOptionChainSnapshotProvider[] {
  if (!Array.isArray(identifiedProvidersInput)) {
    throw new TypeError(
      "Identified Option Chain providers must be an array."
    );
  }

  const providerReferences = new Set<string>();
  return identifiedProvidersInput.map((identifiedProvider, index) => {
    const providerReference = requireNonEmptyText(
      identifiedProvider.providerReference,
      `identifiedProviders[${index}].providerReference`
    );

    if (providerReferences.has(providerReference)) {
      throw new TypeError(
        `Duplicate injected Option Chain provider reference ${providerReference} is not allowed.`
      );
    }
    if (
      typeof identifiedProvider.provider?.readOptionChainSnapshot !== "function"
    ) {
      throw new TypeError(
        `identifiedProviders[${index}].provider must implement readOptionChainSnapshot.`
      );
    }

    providerReferences.add(providerReference);
    return {
      providerReference,
      provider: identifiedProvider.provider
    };
  });
}

/**
 * Resolves exactly one explicitly requested provider from reviewed registry
 * metadata and injected implementations.
 *
 * There is deliberately no default provider, priority order, automatic fallback,
 * retry, polling or vendor discovery. Missing, ambiguous, disabled or
 * environment-ineligible configuration fails before any provider read occurs.
 */
export function resolveActiveOptionChainProviderFromRegistry(
  registryInput: ReviewedOptionChainProviderRegistry,
  identifiedProvidersInput: readonly IdentifiedOptionChainSnapshotProvider[],
  selectionInput: OptionChainProviderSelection
): ResolvedOptionChainProviderSelection {
  const registry = validateReviewedOptionChainProviderRegistry(registryInput);
  const identifiedProviders = validateIdentifiedProviders(
    identifiedProvidersInput
  );
  const providerReference = requireNonEmptyText(
    selectionInput.providerReference,
    "selection.providerReference"
  );

  const registration = registry.registrations.find(
    (candidate) => candidate.providerReference === providerReference
  );
  if (!registration) {
    throw new TypeError(
      "No reviewed Option Chain provider registration exists for the explicit selection."
    );
  }

  const identifiedProvider = identifiedProviders.find(
    (candidate) => candidate.providerReference === providerReference
  );
  if (!identifiedProvider) {
    throw new TypeError(
      "No injected Option Chain provider implementation exists for the explicit selection."
    );
  }

  return {
    registryReference: registry.registryReference,
    binding: bindActiveOptionChainSnapshotProvider(
      identifiedProvider,
      registration,
      selectionInput.environment,
      selectionInput.usageSurface
    )
  };
}

/**
 * Resolves one explicit registry selection and performs one registered snapshot
 * read through the already-established freshness/capability/completeness gates.
 *
 * An unavailable result is returned as unavailable. This boundary never attempts
 * another provider automatically, so provider outage cannot silently change data
 * provenance or licensing scope.
 */
export async function readFreshOptionChainSnapshotFromRegistry(
  registry: ReviewedOptionChainProviderRegistry,
  identifiedProviders: readonly IdentifiedOptionChainSnapshotProvider[],
  selection: OptionChainProviderSelection,
  request: OptionChainReadRequest,
  evaluatedAt: string,
  policy: MarketDataFreshnessPolicy
): Promise<RegistryOptionChainSnapshotReadResult> {
  const resolved = resolveActiveOptionChainProviderFromRegistry(
    registry,
    identifiedProviders,
    selection
  );
  const registeredRead = await readFreshRegisteredOptionChainSnapshot(
    resolved.binding,
    request,
    evaluatedAt,
    policy
  );

  return {
    registryReference: resolved.registryReference,
    ...registeredRead
  };
}
