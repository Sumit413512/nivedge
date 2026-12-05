import type { MarketDataFreshnessPolicy } from "../../domain/market-data";
import {
  indianOptionsUnderlyings,
  type IndianOptionsUnderlying,
} from "../../domain/options-market-data";
import {
  createOptionsWorkspaceFromFreshSnapshot,
  type OptionsWorkspaceReadModel,
} from "./option-chain-read-model";
import type { OptionChainReadRequest } from "./provider";
import {
  readFreshOptionChainSnapshotFromRegistry,
  type ReviewedOptionChainProviderRegistry,
} from "./provider-registry";
import type {
  IdentifiedOptionChainSnapshotProvider,
  OptionChainRuntimeEnvironment,
} from "./provider-registration";
import {
  requireOptionChainProductionLaunchReadiness,
  type ReviewedOptionChainProductionLaunchReadiness,
} from "./provider-launch-readiness";
import { createDisconnectedOptionsSnapshot } from "./workspace-selection";

export type PublicOptionsRuntimeUnavailableReason =
  | "market_data_provider_unconfigured"
  | "market_data_unavailable"
  | "market_data_stale"
  | "market_data_future";

export interface PublicOptionsRuntimeUnconfigured {
  readonly status: "unconfigured";
  readonly reasonReference: string;
}

export interface PublicOptionsRuntimeConfigured {
  readonly status: "configured";
  readonly registry: ReviewedOptionChainProviderRegistry;
  readonly providers: readonly IdentifiedOptionChainSnapshotProvider[];
  readonly providerReference: string;
  readonly environment: OptionChainRuntimeEnvironment;
  readonly freshnessPolicy: MarketDataFreshnessPolicy;
  readonly productionLaunchReadiness?: ReviewedOptionChainProductionLaunchReadiness;
  readonly now: () => string;
}

export type PublicOptionsRuntime =
  | PublicOptionsRuntimeUnconfigured
  | PublicOptionsRuntimeConfigured;

export interface PublicOptionsWorkspaceUnavailableResult {
  readonly status: PublicOptionsRuntimeUnavailableReason;
  readonly reasonReference: string;
  readonly model: OptionsWorkspaceReadModel;
}

export interface PublicOptionsWorkspaceFreshResult {
  readonly status: "fresh";
  readonly registryReference: string;
  readonly registrationReference: string;
  readonly providerReference: string;
  readonly environment: OptionChainRuntimeEnvironment;
  readonly marketDataRightsReference: string;
  readonly complianceReviewReference: string;
  readonly model: OptionsWorkspaceReadModel;
}

export type PublicOptionsWorkspaceResult =
  | PublicOptionsWorkspaceUnavailableResult
  | PublicOptionsWorkspaceFreshResult;

function disconnectedModel(
  underlying: IndianOptionsUnderlying,
): OptionsWorkspaceReadModel {
  return {
    supportedUnderlyings: indianOptionsUnderlyings,
    marketDataConnected: false,
    brokerConnected: false,
    snapshot: createDisconnectedOptionsSnapshot(underlying),
  };
}

function unavailable(input: {
  readonly status: PublicOptionsRuntimeUnavailableReason;
  readonly reasonReference: string;
  readonly underlying: IndianOptionsUnderlying;
}): PublicOptionsWorkspaceUnavailableResult {
  return Object.freeze({
    status: input.status,
    reasonReference: input.reasonReference,
    model: disconnectedModel(input.underlying),
  });
}

/**
 * Public Option Chain read boundary.
 *
 * The usage surface is intentionally not caller-configurable: every configured
 * read resolves the reviewed provider registry with `public_product`, which in
 * turn requires a reviewed `platform_redistribution` market-data rights scope.
 * Account-private broker market data therefore cannot be wired into /options by
 * passing a different surface at the route boundary.
 *
 * Stale/future/unavailable provider states fail closed to a disconnected model.
 * Provider transport exceptions propagate for server diagnostics; this function
 * does not silently switch provider provenance or retry another provider.
 */
export async function readPublicOptionsWorkspace(
  runtime: PublicOptionsRuntime,
  request: OptionChainReadRequest,
): Promise<PublicOptionsWorkspaceResult> {
  if (runtime.status === "unconfigured") {
    return unavailable({
      status: "market_data_provider_unconfigured",
      reasonReference: runtime.reasonReference,
      underlying: request.underlying,
    });
  }

  const evaluatedAt = runtime.now();
  if (runtime.environment === "production") {
    if (runtime.productionLaunchReadiness === undefined) {
      throw new TypeError(
        "Production public Option Chain runtime requires reviewed launch-readiness evidence.",
      );
    }
    requireOptionChainProductionLaunchReadiness({
      registry: runtime.registry,
      providerReference: runtime.providerReference,
      readiness: runtime.productionLaunchReadiness,
      evaluatedAt,
    });
  }

  const registered = await readFreshOptionChainSnapshotFromRegistry(
    runtime.registry,
    runtime.providers,
    {
      providerReference: runtime.providerReference,
      environment: runtime.environment,
      usageSurface: "public_product",
    },
    request,
    evaluatedAt,
    runtime.freshnessPolicy,
  );

  switch (registered.read.status) {
    case "unavailable":
      return unavailable({
        status: "market_data_unavailable",
        reasonReference:
          "public-options/provider-read-unavailable",
        underlying: request.underlying,
      });

    case "stale":
      return unavailable({
        status: "market_data_stale",
        reasonReference:
          "public-options/provider-read-stale",
        underlying: request.underlying,
      });

    case "future":
      return unavailable({
        status: "market_data_future",
        reasonReference:
          "public-options/provider-read-future",
        underlying: request.underlying,
      });

    case "fresh":
      if (registered.marketDataRightsScope !== "platform_redistribution") {
        throw new TypeError(
          "Public Option Chain runtime requires platform redistribution rights.",
        );
      }
      if (registered.usageSurface !== "public_product") {
        throw new TypeError(
          "Public Option Chain runtime returned a non-public usage surface.",
        );
      }

      return Object.freeze({
        status: "fresh" as const,
        registryReference: registered.registryReference,
        registrationReference: registered.registrationReference,
        providerReference: registered.providerReference,
        environment: registered.environment,
        marketDataRightsReference: registered.marketDataRightsReference,
        complianceReviewReference: registered.complianceReviewReference,
        model: createOptionsWorkspaceFromFreshSnapshot(
          registered.read,
          false,
        ),
      });
  }
}

/**
 * Current production/default runtime.
 *
 * Issue #7 has not yet been closed with a licensed platform-wide Indian
 * market-data source and approved production credentials. Keeping this
 * unconfigured makes the public route fail closed without fake prices.
 */
export function createPublicOptionsRuntime(): PublicOptionsRuntime {
  return Object.freeze({
    status: "unconfigured" as const,
    reasonReference:
      "github-issue-7/public-indian-market-data-entitlement-pending",
  });
}
