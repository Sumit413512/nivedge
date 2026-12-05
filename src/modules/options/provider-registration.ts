import type { MarketDataFreshnessPolicy } from "../../domain/market-data";
import { requireNonEmptyText } from "../../domain/validation";
import {
  validateReviewedOptionChainProviderCapabilities,
  type ReviewedOptionChainProviderCapabilities
} from "./provider-capabilities";
import {
  readFreshOptionChainSnapshot,
  type OptionChainReadRequest,
  type OptionChainSnapshotProvider,
  type OptionChainSnapshotReadResult
} from "./provider";

export const optionChainProviderRegistrationContractVersion =
  "nivedge-option-chain-provider-registration/v2" as const;

export const optionChainRuntimeEnvironments = [
  "development",
  "preview",
  "production"
] as const;

export type OptionChainRuntimeEnvironment =
  (typeof optionChainRuntimeEnvironments)[number];

export const optionChainMarketDataRightsScopes = [
  "platform_redistribution",
  "account_private_only"
] as const;

export type OptionChainMarketDataRightsScope =
  (typeof optionChainMarketDataRightsScopes)[number];

export const optionChainUsageSurfaces = [
  "public_product",
  "verified_account_private"
] as const;

export type OptionChainUsageSurface =
  (typeof optionChainUsageSurfaces)[number];

export type OptionChainProviderActivation =
  | {
      readonly state: "disabled";
      readonly reasonReference: string;
    }
  | {
      readonly state: "enabled";
      readonly activationReference: string;
      /**
       * Reference to the reviewed right/license basis for consuming and, where
       * applicable, displaying the market-data fields exposed by this adapter.
       */
      readonly marketDataRightsReference: string;
      /**
       * Declares whether the reviewed rights permit NIVEDGE to display the data
       * across its product or only inside the verified account that owns the
       * provider/broker session. This is a usage boundary, not an authorization
       * token and never contains credentials.
       */
      readonly marketDataRightsScope: OptionChainMarketDataRightsScope;
      /**
       * Reference to the product/compliance review that approved this adapter's
       * runtime use for the listed environments.
       */
      readonly complianceReviewReference: string;
      readonly environments: readonly OptionChainRuntimeEnvironment[];
    };

/**
 * Static NIVEDGE-owned registration for a future market-data adapter.
 *
 * A registration binds one provider identity to reviewed capability metadata and
 * an explicit runtime activation state. It contains no secrets, URLs, SDK
 * clients, API tokens or vendor-specific transport configuration.
 */
export interface ReviewedOptionChainProviderRegistration {
  readonly contractVersion: typeof optionChainProviderRegistrationContractVersion;
  readonly registrationReference: string;
  readonly providerReference: string;
  readonly capabilities: ReviewedOptionChainProviderCapabilities;
  readonly activation: OptionChainProviderActivation;
}

/**
 * Adapter identity is supplied separately from registration metadata so the
 * binding step can prove that reviewed configuration is being attached to the
 * intended injected provider implementation.
 */
export interface IdentifiedOptionChainSnapshotProvider {
  readonly providerReference: string;
  readonly provider: OptionChainSnapshotProvider;
}

export interface ActiveOptionChainProviderBinding {
  readonly registrationReference: string;
  readonly providerReference: string;
  readonly environment: OptionChainRuntimeEnvironment;
  readonly usageSurface: OptionChainUsageSurface;
  readonly marketDataRightsReference: string;
  readonly marketDataRightsScope: OptionChainMarketDataRightsScope;
  readonly complianceReviewReference: string;
  readonly capabilities: ReviewedOptionChainProviderCapabilities;
  readonly provider: OptionChainSnapshotProvider;
}

export interface RegisteredOptionChainSnapshotReadResult {
  readonly registrationReference: string;
  readonly providerReference: string;
  readonly environment: OptionChainRuntimeEnvironment;
  readonly usageSurface: OptionChainUsageSurface;
  readonly marketDataRightsReference: string;
  readonly marketDataRightsScope: OptionChainMarketDataRightsScope;
  readonly complianceReviewReference: string;
  readonly read: OptionChainSnapshotReadResult;
}

function requireRuntimeEnvironment(
  input: string,
  name = "environment"
): OptionChainRuntimeEnvironment {
  if (!(optionChainRuntimeEnvironments as readonly string[]).includes(input)) {
    throw new TypeError(`${name} is not a supported Option Chain runtime environment.`);
  }
  return input as OptionChainRuntimeEnvironment;
}

function requireMarketDataRightsScope(
  input: OptionChainMarketDataRightsScope,
  name = "activation.marketDataRightsScope"
): OptionChainMarketDataRightsScope {
  if (
    !(optionChainMarketDataRightsScopes as readonly string[]).includes(input)
  ) {
    throw new TypeError(
      `${name} is not a supported Option Chain market-data rights scope.`
    );
  }
  return input;
}

function requireUsageSurface(
  input: OptionChainUsageSurface,
  name = "usageSurface"
): OptionChainUsageSurface {
  if (!(optionChainUsageSurfaces as readonly string[]).includes(input)) {
    throw new TypeError(
      `${name} is not a supported Option Chain usage surface.`
    );
  }
  return input;
}

function requireRuntimeEnvironments(
  input: readonly OptionChainRuntimeEnvironment[]
): readonly OptionChainRuntimeEnvironment[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new TypeError(
      "Enabled Option Chain provider registration must include at least one runtime environment."
    );
  }

  const seen = new Set<string>();
  return input.map((environment, index) => {
    const normalized = requireRuntimeEnvironment(
      environment,
      `activation.environments[${index}]`
    );
    if (seen.has(normalized)) {
      throw new TypeError(
        `Duplicate Option Chain runtime environment ${normalized} is not allowed.`
      );
    }
    seen.add(normalized);
    return normalized;
  });
}

export function validateReviewedOptionChainProviderRegistration(
  input: ReviewedOptionChainProviderRegistration
): ReviewedOptionChainProviderRegistration {
  if (
    input.contractVersion !==
    optionChainProviderRegistrationContractVersion
  ) {
    throw new TypeError(
      "Option Chain provider registration contract version is not supported."
    );
  }

  const registrationReference = requireNonEmptyText(
    input.registrationReference,
    "registrationReference"
  );
  const providerReference = requireNonEmptyText(
    input.providerReference,
    "providerReference"
  );
  const capabilities =
    validateReviewedOptionChainProviderCapabilities(
      input.capabilities
    );

  if (capabilities.providerReference !== providerReference) {
    throw new TypeError(
      "Option Chain provider registration does not match the reviewed capability provider reference."
    );
  }

  if (input.activation.state === "disabled") {
    return {
      contractVersion: optionChainProviderRegistrationContractVersion,
      registrationReference,
      providerReference,
      capabilities,
      activation: {
        state: "disabled",
        reasonReference: requireNonEmptyText(
          input.activation.reasonReference,
          "activation.reasonReference"
        )
      }
    };
  }

  if (input.activation.state !== "enabled") {
    throw new TypeError(
      "Option Chain provider registration activation state is not supported."
    );
  }

  return {
    contractVersion: optionChainProviderRegistrationContractVersion,
    registrationReference,
    providerReference,
    capabilities,
    activation: {
      state: "enabled",
      activationReference: requireNonEmptyText(
        input.activation.activationReference,
        "activation.activationReference"
      ),
      marketDataRightsReference: requireNonEmptyText(
        input.activation.marketDataRightsReference,
        "activation.marketDataRightsReference"
      ),
      marketDataRightsScope: requireMarketDataRightsScope(
        input.activation.marketDataRightsScope
      ),
      complianceReviewReference: requireNonEmptyText(
        input.activation.complianceReviewReference,
        "activation.complianceReviewReference"
      ),
      environments: requireRuntimeEnvironments(
        input.activation.environments
      )
    }
  };
}

/**
 * Binds one identified injected provider to one reviewed registration for one
 * runtime environment. Disabled, mismatched or environment-ineligible
 * registrations fail closed before any provider read occurs.
 */
export function bindActiveOptionChainSnapshotProvider(
  identifiedProvider: IdentifiedOptionChainSnapshotProvider,
  registrationInput: ReviewedOptionChainProviderRegistration,
  environmentInput: OptionChainRuntimeEnvironment,
  usageSurfaceInput: OptionChainUsageSurface
): ActiveOptionChainProviderBinding {
  const registration =
    validateReviewedOptionChainProviderRegistration(
      registrationInput
    );
  const environment = requireRuntimeEnvironment(
    environmentInput
  );
  const usageSurface = requireUsageSurface(usageSurfaceInput);
  const adapterProviderReference = requireNonEmptyText(
    identifiedProvider.providerReference,
    "identifiedProvider.providerReference"
  );

  if (adapterProviderReference !== registration.providerReference) {
    throw new TypeError(
      "Injected Option Chain provider identity does not match the reviewed registration."
    );
  }
  if (registration.activation.state !== "enabled") {
    throw new TypeError(
      "Option Chain provider registration is disabled and cannot be bound for runtime reads."
    );
  }
  if (!registration.activation.environments.includes(environment)) {
    throw new TypeError(
      "Option Chain provider registration is not enabled for this runtime environment."
    );
  }
  if (
    usageSurface === "public_product" &&
    registration.activation.marketDataRightsScope !== "platform_redistribution"
  ) {
    throw new TypeError(
      "Public Option Chain usage requires platform redistribution market-data rights."
    );
  }

  return {
    registrationReference: registration.registrationReference,
    providerReference: registration.providerReference,
    environment,
    usageSurface,
    marketDataRightsReference:
      registration.activation.marketDataRightsReference,
    marketDataRightsScope:
      registration.activation.marketDataRightsScope,
    complianceReviewReference:
      registration.activation.complianceReviewReference,
    capabilities: registration.capabilities,
    provider: identifiedProvider.provider
  };
}

/**
 * Reads through an already-active registration binding. The underlying atomic
 * provider read still performs exactly one injected read and independently
 * enforces observation freshness, request identity, reviewed coverage capability
 * and exact completeness-evidence binding.
 *
 * Registration provenance is wrapped around the read result for future audit
 * use without changing the workspace projection contract.
 */
export async function readFreshRegisteredOptionChainSnapshot(
  binding: ActiveOptionChainProviderBinding,
  request: OptionChainReadRequest,
  evaluatedAt: string,
  policy: MarketDataFreshnessPolicy
): Promise<RegisteredOptionChainSnapshotReadResult> {
  const read = await readFreshOptionChainSnapshot(
    binding.provider,
    request,
    evaluatedAt,
    policy,
    binding.capabilities
  );

  return {
    registrationReference: binding.registrationReference,
    providerReference: binding.providerReference,
    environment: binding.environment,
    usageSurface: binding.usageSurface,
    marketDataRightsReference: binding.marketDataRightsReference,
    marketDataRightsScope: binding.marketDataRightsScope,
    complianceReviewReference: binding.complianceReviewReference,
    read
  };
}
