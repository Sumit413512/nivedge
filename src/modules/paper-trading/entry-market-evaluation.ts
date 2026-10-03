import {
  validatePaperFollowRequest,
  type PaperFollowRequest
} from "../../domain/paper-follow";
import {
  requireIso8601Timestamp
} from "../../domain/validation";
import {
  readFreshMarketQuote,
  type MarketQuoteProvider
} from "../market-data/provider";
import {
  createPaperFillDecisionPolicy,
  evaluatePaperEntryFill,
  type PaperFillDecision,
  type PaperFillDecisionPolicy
} from "./fill-decision";
import type {
  MarketQuoteObservation
} from "../../domain/market-data";

export interface PaperEntryMarketDataUnavailable {
  readonly status: "market_data_unavailable";
  readonly evaluatedAt: string;
  readonly policyReference: string;
}

export interface PaperEntryMarketDataBlocked {
  readonly status: "market_data_stale" | "market_data_future";
  readonly observation: MarketQuoteObservation;
  readonly evaluatedAt: string;
  readonly ageMs: number;
  readonly policyReference: string;
}

export type PaperEntryMarketEvaluationResult =
  | PaperFillDecision
  | PaperEntryMarketDataUnavailable
  | PaperEntryMarketDataBlocked;

/**
 * Performs one explicit provider quote read for one eligible paper request.
 *
 * This function never polls, retries, persists or opens a paper position.
 * A filled result is still only PaperFillEvidence and must pass through the
 * existing paper-trading command/service layer before state can change.
 */
export async function evaluatePaperEntryFromMarketProvider(
  provider: MarketQuoteProvider,
  requestInput: PaperFollowRequest,
  evaluatedAtInput: string,
  policyInput: PaperFillDecisionPolicy
): Promise<PaperEntryMarketEvaluationResult> {
  const request = validatePaperFollowRequest(requestInput);
  if (request.status !== "awaiting_market_data") {
    throw new TypeError(
      "Paper market evaluation requires paper follow status=awaiting_market_data."
    );
  }

  const evaluatedAt = requireIso8601Timestamp(
    evaluatedAtInput,
    "evaluatedAt"
  );
  const policy = createPaperFillDecisionPolicy(policyInput);

  const quoteRead = await readFreshMarketQuote(
    provider,
    request.orderDraft.instrument,
    evaluatedAt,
    policy.freshnessPolicy
  );

  if (quoteRead.status === "unavailable") {
    return {
      status: "market_data_unavailable",
      evaluatedAt,
      policyReference: policy.freshnessPolicy.policyReference
    };
  }

  if (quoteRead.status === "stale" || quoteRead.status === "future") {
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

  return evaluatePaperEntryFill(
    request,
    quoteRead.permit,
    policy
  );
}
