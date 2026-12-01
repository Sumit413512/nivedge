import type {
  OptionChainObservation
} from "../../domain/options-market-data";
import type {
  MarketDataFreshnessPolicy
} from "../../domain/market-data";
import {
  createOptionsWorkspaceFromFreshSnapshot,
  type OptionsWorkspaceReadModel
} from "../options/option-chain-read-model";
import {
  createOptionPaperPlanReference,
  type OptionPaperPlanReference
} from "../options/option-paper-plan-reference";
import type { OptionSide } from "../options/instrument-context";
import {
  readFreshOptionChainSnapshot,
  type OptionChainReadRequest,
  type OptionChainSnapshotReadResult
} from "../options/provider";

export interface ZerodhaUserScopedOptionContractMetadata {
  readonly instrument: string;
  readonly symbol: string;
  readonly expiry: string;
  readonly strike: number;
  readonly tickSize: number;
  readonly lotSize: number;
  readonly instrumentType: "CE" | "PE";
  readonly segment: "NFO-OPT";
  readonly exchange: "NFO";
}

export interface ZerodhaUserScopedOptionContractPair {
  readonly strike: number;
  readonly call: ZerodhaUserScopedOptionContractMetadata;
  readonly put: ZerodhaUserScopedOptionContractMetadata;
}

export interface ZerodhaUserScopedOptionChainSnapshot {
  readonly provider: "zerodha_kite";
  readonly account: string;
  readonly coverage: "partial_or_unknown";
  readonly chain: OptionChainObservation;
  readonly contracts: readonly ZerodhaUserScopedOptionContractPair[];
  readonly orderSubmission: "disabled";
  readonly persistence: "none";
}

export const zerodhaUserScopedOptionsFreshnessPolicy: MarketDataFreshnessPolicy =
  Object.freeze({
    policyReference: "zerodha-user-scoped-option-chain-preview-v1",
    maxAgeMs: 30_000,
    maxFutureSkewMs: 1_000
  });

export type ZerodhaUserScopedOptionsWorkspaceResult =
  | {
      readonly status: "fresh";
      readonly model: OptionsWorkspaceReadModel;
      readonly ageMs: number;
      readonly policyReference: string;
      readonly contracts: readonly ZerodhaUserScopedOptionContractPair[];
    }
  | Extract<
      OptionChainSnapshotReadResult,
      { readonly status: "stale" | "future" | "unavailable" }
    >;

function validateContractMetadata(
  input: ZerodhaUserScopedOptionContractMetadata,
  expectedExpiry: string,
  expectedStrike: number,
  expectedType: "CE" | "PE"
): ZerodhaUserScopedOptionContractMetadata {
  if (
    !input ||
    typeof input !== "object" ||
    typeof input.instrument !== "string" ||
    typeof input.symbol !== "string" ||
    input.expiry !== expectedExpiry ||
    input.strike !== expectedStrike ||
    typeof input.tickSize !== "number" ||
    !Number.isFinite(input.tickSize) ||
    input.tickSize <= 0 ||
    typeof input.lotSize !== "number" ||
    !Number.isSafeInteger(input.lotSize) ||
    input.lotSize <= 0 ||
    input.lotSize > 10_000_000 ||
    input.instrumentType !== expectedType ||
    input.segment !== "NFO-OPT" ||
    input.exchange !== "NFO"
  ) {
    throw new TypeError("Zerodha Options preview contract metadata is invalid.");
  }
  const symbol = input.symbol.trim().toUpperCase();
  if (
    !/^[A-Z0-9][A-Z0-9._& -]{0,79}$/.test(symbol) ||
    input.instrument !== "NFO:" + symbol
  ) {
    throw new TypeError("Zerodha Options preview contract identity is invalid.");
  }
  return Object.freeze({
    instrument: input.instrument,
    symbol,
    expiry: expectedExpiry,
    strike: expectedStrike,
    tickSize: input.tickSize,
    lotSize: input.lotSize,
    instrumentType: expectedType,
    segment: "NFO-OPT",
    exchange: "NFO"
  });
}

function validateContractPairs(
  snapshot: ZerodhaUserScopedOptionChainSnapshot
): readonly ZerodhaUserScopedOptionContractPair[] {
  if (
    !Array.isArray(snapshot.contracts) ||
    snapshot.contracts.length !== snapshot.chain.strikes.length
  ) {
    throw new TypeError("Zerodha Options preview contract coverage does not match the quote window.");
  }
  const expected = new Set(snapshot.chain.strikes.map(row => row.strike));
  const seen = new Set<number>();
  const contracts: ZerodhaUserScopedOptionContractPair[] = [];
  for (const pair of snapshot.contracts) {
    if (
      !pair ||
      typeof pair !== "object" ||
      typeof pair.strike !== "number" ||
      !Number.isFinite(pair.strike) ||
      pair.strike <= 0 ||
      !expected.has(pair.strike) ||
      seen.has(pair.strike)
    ) {
      throw new TypeError("Zerodha Options preview contract strike is invalid.");
    }
    const call = validateContractMetadata(
      pair.call,
      snapshot.chain.expiry,
      pair.strike,
      "CE"
    );
    const put = validateContractMetadata(
      pair.put,
      snapshot.chain.expiry,
      pair.strike,
      "PE"
    );
    if (
      call.lotSize !== put.lotSize ||
      call.tickSize !== put.tickSize
    ) {
      throw new TypeError("Zerodha Options preview call/put contract sizing does not match.");
    }
    seen.add(pair.strike);
    contracts.push(Object.freeze({ strike: pair.strike, call, put }));
  }
  if (seen.size !== expected.size) {
    throw new TypeError("Zerodha Options preview contract coverage is incomplete.");
  }
  contracts.sort((left, right) => left.strike - right.strike);
  return Object.freeze(contracts);
}

function validateEnvelope(
  snapshot: ZerodhaUserScopedOptionChainSnapshot,
  expectedAccount: string
): readonly ZerodhaUserScopedOptionContractPair[] {
  if (
    snapshot.provider !== "zerodha_kite" ||
    snapshot.coverage !== "partial_or_unknown" ||
    snapshot.orderSubmission !== "disabled" ||
    snapshot.persistence !== "none"
  ) {
    throw new TypeError(
      "Zerodha Options preview requires a validated read-only partial snapshot."
    );
  }
  if (
    typeof expectedAccount !== "string" ||
    expectedAccount.length < 1 ||
    expectedAccount.length > 64 ||
    snapshot.account !== expectedAccount
  ) {
    throw new TypeError(
      "Zerodha Options preview snapshot account does not match the connected broker account."
    );
  }
  return validateContractPairs(snapshot);
}

/**
 * Adapts one already-validated, user-scoped Zerodha snapshot into the
 * provider-neutral Options freshness/read-model boundary.
 *
 * This deliberately does not claim complete-chain coverage: the bounded Kite
 * snapshot always supplies completenessEvidence: null, so PCR and Max Pain
 * remain unavailable. No persistence, polling or order transport exists here.
 */
export async function readZerodhaUserScopedOptionsWorkspace(
  snapshot: ZerodhaUserScopedOptionChainSnapshot,
  request: OptionChainReadRequest,
  evaluatedAt: string,
  expectedAccount: string,
  policy: MarketDataFreshnessPolicy =
    zerodhaUserScopedOptionsFreshnessPolicy
): Promise<ZerodhaUserScopedOptionsWorkspaceResult> {
  const contracts = validateEnvelope(snapshot, expectedAccount);

  const read = await readFreshOptionChainSnapshot(
    {
      async readOptionChainSnapshot() {
        return {
          observation: snapshot.chain,
          completenessEvidence: null
        };
      }
    },
    request,
    evaluatedAt,
    policy
  );

  if (read.status !== "fresh") return read;

  return Object.freeze({
    status: "fresh",
    model: createOptionsWorkspaceFromFreshSnapshot(read, true),
    ageMs: read.permit.ageMs,
    policyReference: read.permit.policyReference,
    contracts
  });
}

/**
 * Selects one exact call/put LTP from a fresh user-scoped workspace projection
 * for use only as an editable paper-plan starting reference.
 *
 * The reference inherits the already-reviewed freshness age and source label.
 * Missing LTP, strike, expiry or provenance returns null instead of inventing a
 * price. It is not a fill, executable quote, complete-chain claim or order.
 */
export function selectZerodhaUserScopedOptionPlanReference(
  read: Extract<ZerodhaUserScopedOptionsWorkspaceResult, { readonly status: "fresh" }>,
  strike: number,
  optionSide: OptionSide
): OptionPaperPlanReference | null {
  if (!Number.isFinite(strike) || strike <= 0) {
    throw new TypeError("Option paper-plan reference strike is invalid.");
  }
  if (optionSide !== "call" && optionSide !== "put") {
    throw new TypeError("Option paper-plan reference side is invalid.");
  }

  const snapshot = read.model.snapshot;
  if (
    !read.model.marketDataConnected ||
    !read.model.brokerConnected ||
    snapshot.expiry === null ||
    snapshot.sourceLabel === null ||
    snapshot.asOf === null
  ) {
    return null;
  }

  const row = snapshot.strikes.find(item => item.strike === strike);
  if (!row) return null;
  const price = row[optionSide].ltp;
  if (price === null) return null;
  const contractPair = read.contracts.find(item => item.strike === strike);
  if (!contractPair) return null;
  const contract = optionSide === "call" ? contractPair.call : contractPair.put;

  return createOptionPaperPlanReference({
    underlying: snapshot.underlying,
    expiry: snapshot.expiry,
    strike,
    optionSide,
    price,
    instrument: contract.instrument,
    lotSize: contract.lotSize,
    tickSize: contract.tickSize,
    sourceLabel: snapshot.sourceLabel,
    observedAt: snapshot.asOf,
    ageMs: read.ageMs,
    policyReference: read.policyReference
  });
}

