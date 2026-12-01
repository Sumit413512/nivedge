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
  readBrokerDerivativeContract,
  type BrokerDerivativeContract
} from "../paper-trading/broker-derivative-paper-drafts";
import {
  readFreshOptionChainSnapshot,
  type OptionChainReadRequest,
  type OptionChainSnapshotReadResult
} from "../options/provider";

export interface ZerodhaUserScopedOptionContractPair {
  readonly strike: number;
  readonly call: BrokerDerivativeContract;
  readonly put: BrokerDerivativeContract;
}

export interface ZerodhaUserScopedOptionChainSnapshot {
  readonly provider: "zerodha_kite";
  readonly account: string;
  readonly coverage: "partial_or_unknown";
  readonly chain: OptionChainObservation;
  readonly contracts?: readonly ZerodhaUserScopedOptionContractPair[];
  readonly instrumentMasterRetrievedAt?: string;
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
    }
  | Extract<
      OptionChainSnapshotReadResult,
      { readonly status: "stale" | "future" | "unavailable" }
    >;

function validateEnvelope(
  snapshot: ZerodhaUserScopedOptionChainSnapshot,
  expectedAccount: string
): void {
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
  validateEnvelope(snapshot, expectedAccount);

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
    policyReference: read.permit.policyReference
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

  return createOptionPaperPlanReference({
    underlying: snapshot.underlying,
    expiry: snapshot.expiry,
    strike,
    optionSide,
    price,
    sourceLabel: snapshot.sourceLabel,
    observedAt: snapshot.asOf,
    ageMs: read.ageMs,
    policyReference: read.policyReference
  });
}

export interface ZerodhaUserScopedOptionDerivativePlan {
  readonly contract: BrokerDerivativeContract;
  readonly metadataRetrievedAt: string;
  readonly reference: OptionPaperPlanReference;
}

/**
 * Upgrades a fresh paper-plan reference to verified derivative contract
 * planning only when the same broker snapshot carries an exact validated Kite
 * instrument-master contract for the selected strike and side.
 *
 * Missing/invalid contract metadata returns null so callers can retain the
 * generic manual paper planner. This does not create an order or a fill.
 */
export function selectZerodhaUserScopedOptionDerivativePlan(
  snapshot: ZerodhaUserScopedOptionChainSnapshot,
  read: Extract<ZerodhaUserScopedOptionsWorkspaceResult, { readonly status: "fresh" }>,
  strike: number,
  optionSide: OptionSide
): ZerodhaUserScopedOptionDerivativePlan | null {
  const reference = selectZerodhaUserScopedOptionPlanReference(
    read,
    strike,
    optionSide
  );
  if (
    !reference ||
    !Array.isArray(snapshot.contracts) ||
    typeof snapshot.instrumentMasterRetrievedAt !== "string" ||
    !Number.isFinite(Date.parse(snapshot.instrumentMasterRetrievedAt))
  ) {
    return null;
  }

  const pair = snapshot.contracts.find(item => item.strike === strike);
  if (!pair) return null;
  const rawContract = optionSide === "call" ? pair.call : pair.put;
  const contract = readBrokerDerivativeContract(rawContract);
  if (
    !contract ||
    contract.exchange !== "NFO" ||
    contract.segment !== "NFO-OPT" ||
    contract.expiry !== reference.expiry ||
    contract.strike !== reference.strike ||
    contract.instrumentType !== (optionSide === "call" ? "CE" : "PE")
  ) {
    return null;
  }

  return Object.freeze({
    contract,
    metadataRetrievedAt: snapshot.instrumentMasterRetrievedAt,
    reference
  });
}

