import { indianOptionsUnderlyings } from "../../domain/options-market-data";
import type {
  OptionsMarketSnapshot,
  OptionsUnderlying,
  OptionsWorkspaceReadModel
} from "./option-chain-read-model";

export function createDisconnectedOptionsSnapshot(
  underlying: OptionsUnderlying
): OptionsMarketSnapshot {
  return {
    underlying,
    underlyingPrice: null,
    expiry: null,
    daysToExpiry: null,
    indiaVix: null,
    putCallRatio: null,
    maxPain: null,
    atmImpliedVolatility: null,
    sourceLabel: null,
    asOf: null,
    strikes: []
  };
}

/**
 * Selects only the snapshot already bound to the requested underlying. A UI
 * selection is not evidence of another chain or a provider read: without an
 * exact match, all data and provenance stay unavailable for that selection.
 */
export function selectOptionsWorkspaceUnderlying(
  model: OptionsWorkspaceReadModel,
  underlying: OptionsUnderlying
): OptionsWorkspaceReadModel {
  if (
    !indianOptionsUnderlyings.includes(underlying) ||
    !model.supportedUnderlyings.includes(underlying)
  ) {
    throw new TypeError("Selected Options underlying is not supported.");
  }

  if (model.snapshot.underlying === underlying) return model;

  return {
    ...model,
    marketDataConnected: false,
    snapshot: createDisconnectedOptionsSnapshot(underlying)
  };
}
