import type { PaperFollowRequest } from "../../domain/paper-follow";
import type { PaperPosition } from "../../domain/paper-trading";

export interface PaperTradingAggregate {
  readonly request: PaperFollowRequest;
  readonly position: PaperPosition | null;
  readonly revision: number;
}

export interface PaperTradingMutation {
  readonly mutationId: string;
  readonly userId: string;
  readonly requestId: string;
  /**
   * Stable semantic identity for the user-requested operation.
   * Command planners provide this so application-level retries can resolve
   * an already-applied action before re-planning against newer aggregate state.
   */
  readonly operationFingerprint?: string;
  /**
   * null means "create only if absent".
   * A positive revision means compare-and-set against that exact revision.
   */
  readonly expectedRevision: number | null;
  readonly nextRequest: PaperFollowRequest;
  readonly nextPosition: PaperPosition | null;
}

export interface PaperTradingAppliedResult {
  readonly status: "applied";
  readonly aggregate: PaperTradingAggregate;
}

export interface PaperTradingAlreadyAppliedResult {
  readonly status: "already_applied";
  readonly aggregate: PaperTradingAggregate;
}

export interface PaperTradingConflictResult {
  readonly status: "conflict";
  readonly currentRevision: number | null;
}

export type PaperTradingMutationResult =
  | PaperTradingAppliedResult
  | PaperTradingAlreadyAppliedResult
  | PaperTradingConflictResult;

export interface PaperTradingMutationReceipt {
  readonly userId: string;
  readonly mutationId: string;
  readonly requestId: string;
  readonly operationFingerprint: string;
  readonly aggregate: PaperTradingAggregate;
}

/**
 * Persistence-neutral aggregate repository.
 *
 * Implementations must commit request + position as one atomic unit. They must
 * not partially persist a request transition without its corresponding
 * position transition. A concrete database adapter must preserve the same CAS
 * and mutation-idempotency semantics.
 */
export interface PaperTradingRepository {
  findByRequestId(
    userId: string,
    requestId: string
  ): Promise<PaperTradingAggregate | null>;

  listForUser(
    userId: string
  ): Promise<readonly PaperTradingAggregate[]>;

  findMutationReceipt(
    userId: string,
    mutationId: string
  ): Promise<PaperTradingMutationReceipt | null>;

  compareAndSet(
    mutation: PaperTradingMutation
  ): Promise<PaperTradingMutationResult>;
}
