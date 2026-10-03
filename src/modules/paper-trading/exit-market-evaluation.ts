import {
  validatePaperPositionSnapshot,
  type PaperExitReason,
  type PaperPosition
} from "../../domain/paper-trading";
import {
  requireIso8601Timestamp
} from "../../domain/validation";
import {
  readFreshMarketQuote,
  type MarketQuoteProvider
} from "../market-data/provider";
import {
  createPaperExitFillDecisionPolicy,
  evaluatePaperExitFill,
  validatePaperExitReason,
  type PaperExitFillDecision,
  type PaperExitFillDecisionPolicy
} from "./exit-fill-decision";
import type {
  MarketQuoteObservation
} from "../../domain/market-data";

export interface PaperExitMarketDataUnavailable {
  readonly status: "market_data_unavailable";
  readonly evaluatedAt: string;
  readonly policyReference: string;
}

export interface PaperExitMarketDataBlocked {
  readonly status: "market_data_stale" | "market_data_future";
  readonly observation: MarketQuoteObservation;
  readonly evaluatedAt: string;
  readonly ageMs: number;
  readonly policyReference: string;
}

export type PaperExitMarketEvaluationResult =
  | PaperExitFillDecision
  | PaperExitMarketDataUnavailable
  | PaperExitMarketDataBlocked;

/**
 * Performs one explicit provider quote read for one eligible open paper
 * position and requested exit reason.
 *
 * This function never polls, retries, persists or closes a paper position.
 * A filled result is only PaperFillEvidence inside PaperExitFillDecision and
 * must pass through the existing close command/service path before state can
 * change.
 */
export async function evaluatePaperExitFromMarketProvider(
  provider: MarketQuoteProvider,
  positionInput: PaperPosition,
  exitReasonInput: PaperExitReason,
  evaluatedAtInput: string,
  policyInput: PaperExitFillDecisionPolicy
): Promise<PaperExitMarketEvaluationResult> {
  const position = validatePaperPositionSnapshot(
    positionInput
  );
  if (position.status !== "open") {
    throw new TypeError(
      "Paper market exit evaluation requires an open paper position."
    );
  }

  const exitReason = validatePaperExitReason(
    exitReasonInput
  );
  const evaluatedAt = requireIso8601Timestamp(
    evaluatedAtInput,
    "evaluatedAt"
  );
  const policy = createPaperExitFillDecisionPolicy(
    policyInput
  );

  const quoteRead = await readFreshMarketQuote(
    provider,
    position.instrument,
    evaluatedAt,
    policy.freshnessPolicy
  );

  if (quoteRead.status === "unavailable") {
    return {
      status: "market_data_unavailable",
      evaluatedAt,
      policyReference:
        policy.freshnessPolicy.policyReference
    };
  }

  if (quoteRead.status !== "fresh") {
    return {
      status:
        quoteRead.status === "stale"
          ? "market_data_stale"
          : "market_data_future",
      observation: quoteRead.observation,
      evaluatedAt,
      ageMs: quoteRead.ageMs,
      policyReference: quoteRead.policyReference
    };
  }

  return evaluatePaperExitFill(
    position,
    quoteRead.permit,
    exitReason,
    policy
  );
}
