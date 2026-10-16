import {
  indianOptionsUnderlyings,
  type FreshOptionChainPermit,
  type IndianOptionsUnderlying,
  type OptionChainLegObservation
} from "../../domain/options-market-data";
import {
  deriveCompleteOptionChainMetrics,
  type CompleteOptionChainEvidence
} from "./complete-chain-metrics";
import type { FreshOptionChainSnapshotReadResult } from "./provider";

export type OptionsUnderlying = IndianOptionsUnderlying;
export type OptionLegQuote = OptionChainLegObservation;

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

const DAY_MS = 86_400_000;

function indiaDateParts(timestamp: string): {
  readonly year: number;
  readonly month: number;
  readonly day: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const parts = formatter.formatToParts(new Date(timestamp));
  const read = (type: "year" | "month" | "day"): number => {
    const value = parts.find((part) => part.type === type)?.value;
    if (value === undefined) {
      throw new TypeError(
        "Unable to derive the India calendar date from market data timestamp."
      );
    }
    return Number(value);
  };

  return {
    year: read("year"),
    month: read("month"),
    day: read("day")
  };
}

function daysUntilExpiry(
  expiry: string,
  evaluatedAt: string
): number {
  const [year, month, day] = expiry.split("-").map(Number);
  const current = indiaDateParts(evaluatedAt);
  const difference =
    Date.UTC(year, month - 1, day) -
    Date.UTC(current.year, current.month - 1, current.day);
  const days = Math.round(difference / DAY_MS);

  if (days < 0) {
    throw new TypeError(
      "Fresh Option Chain expiry cannot be earlier than the current India calendar date."
    );
  }
  return days;
}

function findAtmStrikeIndex(
  strikes: readonly { readonly strike: number }[],
  underlyingPrice: number
): number {
  if (strikes.length === 0) return -1;

  let selected = 0;
  let selectedDistance = Math.abs(
    strikes[0].strike - underlyingPrice
  );

  for (let index = 1; index < strikes.length; index += 1) {
    const distance = Math.abs(
      strikes[index].strike - underlyingPrice
    );
    if (
      distance < selectedDistance ||
      (distance === selectedDistance &&
        strikes[index].strike < strikes[selected].strike)
    ) {
      selected = index;
      selectedDistance = distance;
    }
  }

  return selected;
}

function deriveAtmImpliedVolatility(
  strikes: readonly OptionChainStrike[]
): number | null {
  const atm = strikes.find((row) => row.isAtm);
  if (
    !atm ||
    atm.call.impliedVolatility === null ||
    atm.put.impliedVolatility === null
  ) {
    return null;
  }

  return (
    (atm.call.impliedVolatility + atm.put.impliedVolatility) /
    2
  );
}

/**
 * Converts an already validated, fresh provider-neutral Option Chain permit
 * into the UI projection. This function performs no provider read and no I/O.
 *
 * A generic fresh permit does not prove that the provider returned the complete
 * tradable strike set. Therefore chain-wide PCR and Max Pain stay unavailable
 * here even if every returned row happens to contain OI. ATM IV is safe to
 * derive because it depends only on the selected ATM row.
 */
export function createOptionsWorkspaceFromFreshChain(
  permit: FreshOptionChainPermit,
  brokerConnected = false
): OptionsWorkspaceReadModel {
  const { observation } = permit;
  const atmIndex = findAtmStrikeIndex(
    observation.strikes,
    observation.underlyingPrice
  );
  const strikes: readonly OptionChainStrike[] =
    observation.strikes.map((row, index) => ({
      strike: row.strike,
      call: row.call,
      put: row.put,
      isAtm: index === atmIndex
    }));

  return {
    supportedUnderlyings: indianOptionsUnderlyings,
    marketDataConnected: true,
    brokerConnected,
    snapshot: {
      underlying: observation.underlying,
      underlyingPrice: observation.underlyingPrice,
      expiry: observation.expiry,
      daysToExpiry: daysUntilExpiry(
        observation.expiry,
        permit.evaluatedAt
      ),
      indiaVix: observation.indiaVix,
      putCallRatio: null,
      maxPain: null,
      atmImpliedVolatility: deriveAtmImpliedVolatility(strikes),
      sourceLabel: observation.sourceLabel,
      asOf: observation.observedAt,
      strikes
    }
  };
}

/**
 * Projects a fresh chain with explicit provider-supplied completeness evidence.
 * The evidence is re-bound to the exact observation by the complete-chain
 * metrics layer before PCR or Max Pain can enter the workspace model.
 */
export function createOptionsWorkspaceFromCompleteFreshChain(
  permit: FreshOptionChainPermit,
  evidence: CompleteOptionChainEvidence,
  brokerConnected = false
): OptionsWorkspaceReadModel {
  const base = createOptionsWorkspaceFromFreshChain(
    permit,
    brokerConnected
  );
  const metrics = deriveCompleteOptionChainMetrics(
    permit.observation,
    evidence
  );

  return {
    ...base,
    snapshot: {
      ...base.snapshot,
      putCallRatio: metrics.putCallRatio,
      maxPain: metrics.maxPain
    }
  };
}

/**
 * Projects the fresh result of the atomic provider-snapshot read boundary.
 *
 * Partial/unknown coverage uses the generic fresh projection and keeps chain-wide
 * metrics unavailable. Only validated completeness evidence from the same atomic
 * snapshot can select the complete-chain projection.
 */
export function createOptionsWorkspaceFromFreshSnapshot(
  read: FreshOptionChainSnapshotReadResult,
  brokerConnected = false
): OptionsWorkspaceReadModel {
  return read.completenessEvidence === null
    ? createOptionsWorkspaceFromFreshChain(
        read.permit,
        brokerConnected
      )
    : createOptionsWorkspaceFromCompleteFreshChain(
        read.permit,
        read.completenessEvidence,
        brokerConnected
      );
}

/**
 * Current production projection.
 *
 * Until issue #7 is resolved with an approved/licensed market-data source and a
 * concrete adapter is reviewed, the Options workspace stays deliberately
 * disconnected. It never generates sample premiums, Greeks, OI, IV or index
 * values to make the UI look populated.
 */
export async function readOptionsWorkspace(): Promise<OptionsWorkspaceReadModel> {
  return {
    supportedUnderlyings: indianOptionsUnderlyings,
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
