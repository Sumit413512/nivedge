import type { PaperTradeContext } from "../../domain/paper-trade-context";

export interface PaperJournalAggregate {
  readonly context: PaperTradeContext;
  readonly revision: number;
}

export interface PaperJournalMutation {
  readonly mutationId: string;
  readonly userId: string;
  readonly requestId: string;
  /**
   * Stable semantic identity for the requested journal operation.
   * It must not depend on the current aggregate revision.
   */
  readonly operationFingerprint?: string;
  /**
   * null means create only if absent.
   * A positive revision means compare-and-set against that exact revision.
   */
  readonly expectedRevision: number | null;
  readonly nextContext: PaperTradeContext;
}

export interface PaperJournalAppliedResult {
  readonly status: "applied";
  readonly aggregate: PaperJournalAggregate;
}

export interface PaperJournalAlreadyAppliedResult {
  readonly status: "already_applied";
  readonly aggregate: PaperJournalAggregate;
}

export interface PaperJournalConflictResult {
  readonly status: "conflict";
  readonly currentRevision: number | null;
}

export type PaperJournalMutationResult =
  | PaperJournalAppliedResult
  | PaperJournalAlreadyAppliedResult
  | PaperJournalConflictResult;

export interface PaperJournalMutationReceipt {
  readonly userId: string;
  readonly mutationId: string;
  readonly requestId: string;
  readonly operationFingerprint: string;
  readonly aggregate: PaperJournalAggregate;
}

/**
 * Persistence-neutral journal repository.
 *
 * Journal state has its own revision so append-only user notes do not contend
 * with the paper request/position aggregate revision. A future durable adapter
 * must preserve owner scoping, exact CAS, append-only validation and mutation
 * receipt idempotency in one atomic transaction.
 */
export interface PaperJournalRepository {
  findByRequestId(
    userId: string,
    requestId: string
  ): Promise<PaperJournalAggregate | null>;

  listForUser(
    userId: string
  ): Promise<readonly PaperJournalAggregate[]>;

  findMutationReceipt(
    userId: string,
    mutationId: string
  ): Promise<PaperJournalMutationReceipt | null>;

  compareAndSet(
    mutation: PaperJournalMutation
  ): Promise<PaperJournalMutationResult>;
}
