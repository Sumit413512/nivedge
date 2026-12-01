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
  readFreshOptionChainSnapshot,
  type OptionChainReadRequest,
  type OptionChainSnapshotReadResult
} from "../options/provider";

export interface ZerodhaUserScopedOptionChainSnapshot {
  readonly provider: "zerodha_kite";
  readonly account: string;
  readonly coverage: "partial_or_unknown";
  readonly chain: OptionChainObservation;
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
