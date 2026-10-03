import type { PaperTradePlanInput } from "../../domain/paper-trading";
import {
  planOpenPaperTradingMutation,
  type OpenPaperTradingMutationInput
} from "./commands";
import type {
  PaperEntryMarketEvaluationResult
} from "./entry-market-evaluation";
import type {
  PaperTradingAggregate,
  PaperTradingMutation
} from "./repository";

export type PaperEntryFilledResult = Extract<
  PaperEntryMarketEvaluationResult,
  { readonly status: "filled" }
>;

export type PaperEntryNotReadyResult = Exclude<
  PaperEntryMarketEvaluationResult,
  { readonly status: "filled" }
>;

export interface BuildPaperOpenProposalInput {
  readonly mutationId: string;
  readonly positionId: string;
  readonly plan: PaperTradePlanInput;
}

export interface PaperOpenProposedResult {
  readonly status: "proposed";
  readonly mutation: PaperTradingMutation;
  readonly fill: PaperEntryFilledResult;
}

export interface PaperOpenNotReadyResult {
  readonly status: "not_ready";
  readonly evaluation: PaperEntryNotReadyResult;
}

export type PaperOpenProposalResult =
  | PaperOpenProposedResult
  | PaperOpenNotReadyResult;

/**
 * Converts one paper-entry market evaluation into an open-position mutation
 * proposal without applying it.
 *
 * Normal market/order states that do not produce a simulated fill remain
 * explicit "not_ready" results. Only a filled result is handed to the existing
 * open command planner, which revalidates request/plan/fill binding and creates
 * a revision-bound CAS mutation.
 *
 * This function never reads a provider, writes a repository, retries, polls,
 * opens a position or submits a broker order.
 */
export function buildPaperOpenProposal(
  aggregate: PaperTradingAggregate,
  evaluation: PaperEntryMarketEvaluationResult,
  input: BuildPaperOpenProposalInput
): PaperOpenProposalResult {
  if (evaluation.status !== "filled") {
    return {
      status: "not_ready",
      evaluation
    };
  }

  const command: OpenPaperTradingMutationInput = {
    mutationId: input.mutationId,
    positionId: input.positionId,
    plan: input.plan,
    entryEvidence: evaluation.evidence
  };

  return {
    status: "proposed",
    mutation: planOpenPaperTradingMutation(
      aggregate,
      command
    ),
    fill: evaluation
  };
}
