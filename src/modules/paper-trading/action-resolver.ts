import type { VerifiedIdentity } from "../identity/auth-context";
import { validatePaperTradingState } from "./aggregate";
import {
  createPaperTradeActionEnvelope,
  planPaperTradeUserAction,
  type PaperTradeActionEnvelope,
  type PaperTradeUserActionPlan
} from "./action-policy";
import type {
  PaperTradePersistenceUnavailableReason
} from "./read-loader";
import type {
  PaperTradingAggregate,
  PaperTradingRepository
} from "./repository";
import {
  createPaperTradeMutationScopeFromVerifiedIdentity
} from "./verified-mutation-scope";
import type {
  PaperTradingRequestScope
} from "./service";

export interface PaperTradeActionSourceUnavailable {
  readonly status: "persistence_unavailable";
  readonly reason: PaperTradePersistenceUnavailableReason;
}

export interface PaperTradeActionSourceReady {
  readonly status: "ready";
  readonly repository: PaperTradingRepository;
}

export type PaperTradeActionSource =
  | PaperTradeActionSourceUnavailable
  | PaperTradeActionSourceReady;

export interface PaperTradeActionRuntime {
  readonly source: PaperTradeActionSource;
  readonly loadVerifiedIdentity: () => Promise<VerifiedIdentity | null>;
}

export interface PaperTradeActionAuthenticationRequiredResult {
  readonly status: "authentication_required";
}

export interface PaperTradeActionPersistenceUnavailableResult {
  readonly status: "persistence_unavailable";
  readonly reason: PaperTradePersistenceUnavailableReason;
}

export interface PaperTradeActionNotFoundResult {
  readonly status: "not_found";
}

export interface PaperTradeActionResolvedResult {
  readonly status: "resolved";
  readonly scope: PaperTradingRequestScope;
  readonly aggregate: PaperTradingAggregate;
  readonly plan: PaperTradeUserActionPlan;
}

export type PaperTradeActionResolution =
  | PaperTradeActionAuthenticationRequiredResult
  | PaperTradeActionPersistenceUnavailableResult
  | PaperTradeActionNotFoundResult
  | PaperTradeActionResolvedResult;

function requireAggregateRevision(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      "Paper trading aggregate revision must be a positive safe integer."
    );
  }
  return value;
}

/**
 * Resolves one user Paper Trade action against owner-scoped persisted state.
 *
 * This is deliberately a non-applying boundary. It never executes a mutation,
 * reads market data, polls, retries or submits anything to a broker. The
 * caller must pass the returned plan through the existing service/proposal
 * layers if and when a verified persistence runtime is enabled.
 */
export async function resolvePaperTradeUserAction(
  runtime: PaperTradeActionRuntime,
  envelopeInput: PaperTradeActionEnvelope
): Promise<PaperTradeActionResolution> {
  if (runtime.source.status === "persistence_unavailable") {
    return {
      status: "persistence_unavailable",
      reason: runtime.source.reason
    };
  }

  const identity = await runtime.loadVerifiedIdentity();
  if (identity === null) {
    return { status: "authentication_required" };
  }

  const envelope = createPaperTradeActionEnvelope(envelopeInput);
  const scope =
    createPaperTradeMutationScopeFromVerifiedIdentity(
      identity,
      envelope.requestId
    );

  const aggregateInput =
    await runtime.source.repository.findByRequestId(
      scope.userId,
      scope.requestId
    );
  if (aggregateInput === null) {
    return { status: "not_found" };
  }

  const state = validatePaperTradingState(
    aggregateInput.request,
    aggregateInput.position
  );

  if (
    state.request.userId !== scope.userId ||
    state.request.id !== scope.requestId
  ) {
    throw new TypeError(
      "Paper trading repository returned an aggregate outside the verified owner/request scope."
    );
  }

  const aggregate: PaperTradingAggregate = Object.freeze({
    request: state.request,
    position: state.position,
    revision: requireAggregateRevision(
      aggregateInput.revision
    )
  });

  return {
    status: "resolved",
    scope,
    aggregate,
    plan: planPaperTradeUserAction(
      state.request.status,
      envelope
    )
  };
}
