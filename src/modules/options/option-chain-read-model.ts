export type OptionsUnderlying =
  | "NIFTY"
  | "BANKNIFTY"
  | "FINNIFTY";

export interface OptionLegQuote {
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

export interface OptionChainStrike {
  readonly strike: number;
  readonly call: OptionLegQuote;
  readonly put: OptionLegQuote;
  readonly isAtm: boolean;
}

export interface OptionsMarketSnapshot {
  readonly underlying: OptionsUnderlying;
  readonly underlyingPrice: number | null;
  readonly expiry: string | null;
  readonly daysToExpiry: number | null;
  readonly indiaVix: number | null;
  readonly putCallRatio: number | null;
  readonly maxPain: number | null;
  readonly atmImpliedVolatility: number | null;
  readonly sourceLabel: string | null;
  readonly asOf: string | null;
  readonly strikes: readonly OptionChainStrike[];
}

export interface OptionsWorkspaceReadModel {
  readonly supportedUnderlyings: readonly OptionsUnderlying[];
  readonly snapshot: OptionsMarketSnapshot;
  readonly marketDataConnected: boolean;
  readonly brokerConnected: boolean;
}

/**
 * Provider-neutral options workspace projection.
 *
 * Until an approved market-data adapter is connected, this read model stays
 * deliberately empty. It exposes supported instrument choices and null market
 * fields rather than generating sample premiums, Greeks, OI, IV or index values.
 */
export async function readOptionsWorkspace(): Promise<OptionsWorkspaceReadModel> {
  return {
    supportedUnderlyings: ["NIFTY", "BANKNIFTY", "FINNIFTY"],
    marketDataConnected: false,
    brokerConnected: false,
    snapshot: {
      underlying: "NIFTY",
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
    }
  };
}
