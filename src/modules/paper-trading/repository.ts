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

  compareAndSet(
    mutation: PaperTradingMutation
  ): Promise<PaperTradingMutationResult>;
}
