import { requireNonEmptyText } from "../../domain/validation";
import {
  validatePaperJournalCreate,
  validatePaperJournalState,
  validatePaperJournalTransition
} from "./journal-aggregate";
import type {
  PaperJournalAggregate,
  PaperJournalMutation,
  PaperJournalMutationReceipt,
  PaperJournalMutationResult,
  PaperJournalRepository
} from "./journal-repository";

interface AppliedJournalMutationRecord {
  readonly fingerprint: string;
  readonly requestId: string;
  readonly operationFingerprint: string;
  readonly aggregate: PaperJournalAggregate;
}

type NormalizedPaperJournalMutation =
  PaperJournalMutation & {
    readonly operationFingerprint: string;
  };

function requireExpectedRevision(
  value: number | null
): number | null {
  if (value === null) return null;

  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      "expectedRevision must be null or a positive safe integer."
    );
  }

  return value;
}

function requireAggregateRevision(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      "Paper journal aggregate revision must be a positive safe integer."
    );
  }

  return value;
}

function stableSerialize(value: unknown): string {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) {
      throw new TypeError(
        "Paper journal mutation contains a non-serializable value."
      );
    }
    return serialized;
  }

  if (Array.isArray(value)) {
    return `[${value
      .map(stableSerialize)
      .join(",")}]`;
  }

  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    const keys = Object.keys(object)
      .filter((key) => object[key] !== undefined)
      .sort();

    return `{${keys
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableSerialize(
            object[key]
          )}`
      )
      .join(",")}}`;
  }

  throw new TypeError(
    "Paper journal mutation contains a non-serializable value."
  );
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function mutationKey(
  userId: string,
  mutationId: string
): string {
  return `${userId}\u0000${mutationId}`;
}

function normalizeMutation(
  mutation: PaperJournalMutation
): NormalizedPaperJournalMutation {
  const mutationId = requireNonEmptyText(
    mutation.mutationId,
    "mutationId"
  );
  const userId = requireNonEmptyText(
    mutation.userId,
    "userId"
  );
  const requestId = requireNonEmptyText(
    mutation.requestId,
    "requestId"
  );
  const expectedRevision = requireExpectedRevision(
    mutation.expectedRevision
  );
  const next = validatePaperJournalState(
    mutation.nextContext
  );

  if (next.context.userId !== userId) {
    throw new TypeError(
      "nextContext.userId must match mutation userId."
    );
  }
  if (
    next.context.paperFollowRequestId !== requestId
  ) {
    throw new TypeError(
      "nextContext.paperFollowRequestId must match mutation requestId."
    );
  }

  const normalizedBase = {
    mutationId,
    userId,
    requestId,
    expectedRevision,
    nextContext: next.context
  };

  const operationFingerprint =
    mutation.operationFingerprint === undefined
      ? `legacy:${stableSerialize(normalizedBase)}`
      : requireNonEmptyText(
          mutation.operationFingerprint,
          "operationFingerprint"
        );

  return {
    ...normalizedBase,
    operationFingerprint
  };
}

/**
 * Test/development journal repository only.
 *
 * It models the atomic/CAS/idempotency behavior required from a future
 * dedicated NIVEDGE database adapter without performing network or database I/O.
 */
export class InMemoryPaperJournalRepository
  implements PaperJournalRepository
{
  private readonly aggregates = new Map<
    string,
    PaperJournalAggregate
  >();

  private readonly appliedMutations = new Map<
    string,
    AppliedJournalMutationRecord
  >();

  async findByRequestId(
    userIdInput: string,
    requestIdInput: string
  ): Promise<PaperJournalAggregate | null> {
    const userId = requireNonEmptyText(
      userIdInput,
      "userId"
    );
    const requestId = requireNonEmptyText(
      requestIdInput,
      "requestId"
    );
    const aggregate = this.aggregates.get(requestId);

    if (
      aggregate === undefined ||
      aggregate.context.userId !== userId
    ) {
      return null;
    }

    return clone(aggregate);
  }

  async listForUser(
    userIdInput: string
  ): Promise<readonly PaperJournalAggregate[]> {
    const userId = requireNonEmptyText(
      userIdInput,
      "userId"
    );

    return [...this.aggregates.values()]
      .filter(
        (aggregate) =>
          aggregate.context.userId === userId
      )
      .sort((left, right) => {
        const captureCompare =
          left.context.setupSnapshot.capturedAt.localeCompare(
            right.context.setupSnapshot.capturedAt
          );

        return captureCompare !== 0
          ? captureCompare
          : left.context.paperFollowRequestId.localeCompare(
              right.context.paperFollowRequestId
            );
      })
      .map(clone);
  }

  async findMutationReceipt(
    userIdInput: string,
    mutationIdInput: string
  ): Promise<PaperJournalMutationReceipt | null> {
    const userId = requireNonEmptyText(
      userIdInput,
      "userId"
    );
    const mutationId = requireNonEmptyText(
      mutationIdInput,
      "mutationId"
    );
    const record = this.appliedMutations.get(
      mutationKey(userId, mutationId)
    );

    if (record === undefined) return null;

    return {
      userId,
      mutationId,
      requestId: record.requestId,
      operationFingerprint:
        record.operationFingerprint,
      aggregate: clone(record.aggregate)
    };
  }

  async compareAndSet(
    mutationInput: PaperJournalMutation
  ): Promise<PaperJournalMutationResult> {
    const mutation = normalizeMutation(
      mutationInput
    );
    const fingerprint = stableSerialize(mutation);
    const appliedKey = mutationKey(
      mutation.userId,
      mutation.mutationId
    );
    const priorMutation =
      this.appliedMutations.get(appliedKey);

    if (priorMutation !== undefined) {
      if (
        priorMutation.fingerprint !== fingerprint
      ) {
        throw new TypeError(
          "mutationId was already applied with different paper journal data."
        );
      }

      return {
        status: "already_applied",
        aggregate: clone(priorMutation.aggregate)
      };
    }

    const current = this.aggregates.get(
      mutation.requestId
    );

    if (current === undefined) {
      if (mutation.expectedRevision !== null) {
        return {
          status: "conflict",
          currentRevision: null
        };
      }

      const next = validatePaperJournalState(
        mutation.nextContext
      );
      validatePaperJournalCreate(next);

      const aggregate: PaperJournalAggregate = {
        context: clone(next.context),
        revision: 1
      };

      this.aggregates.set(
        mutation.requestId,
        aggregate
      );
      this.appliedMutations.set(appliedKey, {
        fingerprint,
        requestId: mutation.requestId,
        operationFingerprint:
          mutation.operationFingerprint,
        aggregate: clone(aggregate)
      });

      return {
        status: "applied",
        aggregate: clone(aggregate)
      };
    }

    if (
      current.context.userId !== mutation.userId
    ) {
      return {
        status: "conflict",
        currentRevision: null
      };
    }

    const currentRevision =
      requireAggregateRevision(current.revision);

    if (
      mutation.expectedRevision === null ||
      mutation.expectedRevision !== currentRevision
    ) {
      return {
        status: "conflict",
        currentRevision
      };
    }

    if (
      currentRevision >= Number.MAX_SAFE_INTEGER
    ) {
      throw new TypeError(
        "Paper journal aggregate revision cannot be incremented safely."
      );
    }

    const next = validatePaperJournalState(
      mutation.nextContext
    );
    validatePaperJournalTransition(
      { context: current.context },
      next
    );

    const aggregate: PaperJournalAggregate = {
      context: clone(next.context),
      revision: currentRevision + 1
    };

    this.aggregates.set(
      mutation.requestId,
      aggregate
    );
    this.appliedMutations.set(appliedKey, {
      fingerprint,
      requestId: mutation.requestId,
      operationFingerprint:
        mutation.operationFingerprint,
      aggregate: clone(aggregate)
    });

    return {
      status: "applied",
      aggregate: clone(aggregate)
    };
  }
}
