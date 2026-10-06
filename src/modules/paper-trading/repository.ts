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
   * Stable semantic identity for the paper-state operation itself.
   * Command planners provide this so service retries can resolve an
   * already-applied operation after aggregate state has advanced.
   */
  readonly operationFingerprint?: string;
  /**
   * Optional stable identity of the user action that caused this mutation.
   *
   * This is distinct from operationFingerprint because market-derived close
   * evidence is not known until after quote evaluation. Persisting the action
   * fingerprint in the same atomic receipt lets an action retry prove that a
   * prior mutation with the same actionId belongs to the same user intent
   * before reading a second quote.
   */
  readonly actionFingerprint?: string;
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
  readonly actionFingerprint?: string;
  readonly aggregate: PaperTradingAggregate;
}

/**
 * Persistence-neutral aggregate repository.
 *
 * Implementations must commit request + position + mutation receipt as one
 * atomic unit. They must not partially persist a request transition without
 * its corresponding position/receipt transition. A concrete database adapter
 * must preserve the same CAS, operation-idempotency and action-idempotency
 * semantics.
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
