import {
  planClosePaperTradingMutation,
  type ClosePaperTradingMutationInput
} from "./commands";
import type {
  PaperExitMarketEvaluationResult
} from "./exit-market-evaluation";
import type {
  PaperTradingAggregate,
  PaperTradingMutation
} from "./repository";

export type PaperExitFilledResult = Extract<
  PaperExitMarketEvaluationResult,
  { readonly status: "filled" }
>;

export type PaperExitNotReadyResult = Exclude<
  PaperExitMarketEvaluationResult,
  { readonly status: "filled" }
>;

export interface BuildPaperCloseProposalInput {
  readonly mutationId: string;
}

export interface PaperCloseProposedResult {
  readonly status: "proposed";
  readonly mutation: PaperTradingMutation;
  readonly fill: PaperExitFilledResult;
}

export interface PaperCloseNotReadyResult {
  readonly status: "not_ready";
  readonly evaluation: PaperExitNotReadyResult;
}

export type PaperCloseProposalResult =
  | PaperCloseProposedResult
  | PaperCloseNotReadyResult;

/**
 * Converts one paper-exit market evaluation into a close-position mutation
 * proposal without applying it.
 *
 * Unavailable, stale, future, waiting and unsupported outcomes remain explicit
 * not_ready results. Only filled exit evidence is passed to the existing close
 * command planner, which revalidates aggregate/request/position/fill binding and
 * creates a revision-bound CAS mutation.
 *
 * This function never reads a provider, writes a repository, retries, polls,
 * closes a position or submits a broker order.
 */
export function buildPaperCloseProposal(
  aggregate: PaperTradingAggregate,
  evaluation: PaperExitMarketEvaluationResult,
  input: BuildPaperCloseProposalInput
): PaperCloseProposalResult {
  if (evaluation.status !== "filled") {
    return {
      status: "not_ready",
      evaluation
    };
  }

  const command: ClosePaperTradingMutationInput = {
    mutationId: input.mutationId,
    exitEvidence: evaluation.evidence,
    exitReason: evaluation.exitReason
  };

  return {
    status: "proposed",
    mutation: planClosePaperTradingMutation(
      aggregate,
      command
    ),
    fill: evaluation
  };
}
