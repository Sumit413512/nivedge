import "server-only";

import {
  evaluateOptionChainFreshness,
  indianOptionsUnderlyings,
  requireFreshOptionChain,
  type OptionChainObservation
} from "@/domain/options-market-data";
import type { MarketDataFreshnessPolicy } from "@/domain/market-data";
import {
  createOptionsWorkspaceFromFreshChain,
  type OptionsWorkspaceReadModel
} from "@/modules/options/option-chain-read-model";
import { createDisconnectedOptionsSnapshot } from "@/modules/options/workspace-selection";

export const developmentZerodhaOptionChainFreshnessPolicy: MarketDataFreshnessPolicy =
  Object.freeze({
    policyReference: "development-zerodha-option-chain-v1",
    maxAgeMs: 30_000,
    maxFutureSkewMs: 5_000
  });

export type DevelopmentZerodhaOptionsProjection =
  | {
      readonly status: "fresh";
      readonly model: OptionsWorkspaceReadModel;
      readonly ageMs: number;
      readonly policyReference: string;
    }
  | {
      readonly status: "stale" | "future";
      readonly model: OptionsWorkspaceReadModel;
      readonly ageMs: number;
      readonly policyReference: string;
    };

function disconnectedBrokerModel(
  observation: OptionChainObservation
): OptionsWorkspaceReadModel {
  return {
    supportedUnderlyings: indianOptionsUnderlyings,
    marketDataConnected: false,
    brokerConnected: true,
    snapshot: createDisconnectedOptionsSnapshot(observation.underlying)
  };
}

export function projectDevelopmentZerodhaOptionChain(
  observation: OptionChainObservation,
  evaluatedAt: string
): DevelopmentZerodhaOptionsProjection {
  const evaluation = evaluateOptionChainFreshness(
    observation,
    evaluatedAt,
    developmentZerodhaOptionChainFreshnessPolicy
  );

  if (evaluation.status !== "fresh") {
    return Object.freeze({
      status: evaluation.status,
      model: disconnectedBrokerModel(evaluation.observation),
      ageMs: evaluation.ageMs,
      policyReference: evaluation.policy.policyReference
    });
  }

  const permit = requireFreshOptionChain(
    evaluation.observation,
    evaluation.evaluatedAt,
    developmentZerodhaOptionChainFreshnessPolicy
  );

  return Object.freeze({
    status: "fresh",
    model: createOptionsWorkspaceFromFreshChain(permit, true),
    ageMs: permit.ageMs,
    policyReference: permit.policyReference
  });
}
