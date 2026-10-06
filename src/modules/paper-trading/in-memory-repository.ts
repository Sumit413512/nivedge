import { requireNonEmptyText } from "../../domain/validation";
import {
  validatePaperTradingCreate,
  validatePaperTradingState,
  validatePaperTradingTransition
} from "./aggregate";
import type {
  PaperTradingAggregate,
  PaperTradingMutation,
  PaperTradingMutationResult,
  PaperTradingMutationReceipt,
  PaperTradingRepository
} from "./repository";

interface AppliedMutationRecord {
  readonly fingerprint: string;
  readonly requestId: string;
  readonly operationFingerprint: string;
  readonly actionFingerprint?: string;
  readonly aggregate: PaperTradingAggregate;
}

type NormalizedPaperTradingMutation = PaperTradingMutation & {
  readonly operationFingerprint: string;
};

function requireExpectedRevision(value: number | null): number | null {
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
      "Paper trading aggregate revision must be a positive safe integer."
    );
  }
  return value;
}

function normalizeMutation(
  mutation: PaperTradingMutation
): NormalizedPaperTradingMutation {
  const userId = requireNonEmptyText(mutation.userId, "userId");
  const requestId = requireNonEmptyText(
    mutation.requestId,
    "requestId"
  );
  const mutationId = requireNonEmptyText(
    mutation.mutationId,
    "mutationId"
  );
  const expectedRevision = requireExpectedRevision(
    mutation.expectedRevision
  );
  const next = validatePaperTradingState(
    mutation.nextRequest,
    mutation.nextPosition
  );

  if (next.request.id !== requestId) {
    throw new TypeError(
      "nextRequest.id must match mutation requestId."
    );
  }
  if (next.request.userId !== userId) {
    throw new TypeError(
      "nextRequest.userId must match mutation userId."
    );
  }

  const normalizedBase = {
    mutationId,
    userId,
    requestId,
    expectedRevision,
    nextRequest: next.request,
    nextPosition: next.position
  };
  const operationFingerprint =
    mutation.operationFingerprint === undefined
      ? `legacy:${stableSerialize(normalizedBase)}`
      : requireNonEmptyText(
          mutation.operationFingerprint,
          "operationFingerprint"
        );
  const actionFingerprint =
    mutation.actionFingerprint === undefined
      ? undefined
      : requireNonEmptyText(
          mutation.actionFingerprint,
          "actionFingerprint"
        );

  return {
    ...normalizedBase,
    operationFingerprint,
    actionFingerprint
  };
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
        "Paper trading mutation contains a non-serializable value."
      );
    }
    return serialized;
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }

  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    const keys = Object.keys(object)
      .filter((key) => object[key] !== undefined)
      .sort();

    return `{${keys
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableSerialize(object[key])}`
      )
      .join(",")}}`;
  }

  throw new TypeError(
    "Paper trading mutation contains a non-serializable value."
  );
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function mutationKey(userId: string, mutationId: string): string {
  return `${userId}\u0000${mutationId}`;
}

/**
 * Test/development repository only.
 *
 * It deliberately performs no network or database I/O. The implementation
 * models the atomic/CAS/idempotency behavior a future dedicated NIVEDGE
 * persistence adapter must provide.
 */
export class InMemoryPaperTradingRepository
  implements PaperTradingRepository
{
  private readonly aggregates = new Map<
    string,
    PaperTradingAggregate
  >();

  private readonly appliedMutations = new Map<
    string,
    AppliedMutationRecord
  >();

  async findByRequestId(
    userIdInput: string,
    requestIdInput: string
  ): Promise<PaperTradingAggregate | null> {
    const userId = requireNonEmptyText(userIdInput, "userId");
    const requestId = requireNonEmptyText(
      requestIdInput,
      "requestId"
    );
    const aggregate = this.aggregates.get(requestId);

    if (!aggregate || aggregate.request.userId !== userId) {
      return null;
    }

    return clone(aggregate);
  }

  async listForUser(
    userIdInput: string
  ): Promise<readonly PaperTradingAggregate[]> {
    const userId = requireNonEmptyText(userIdInput, "userId");

    return [...this.aggregates.values()]
      .filter((aggregate) => aggregate.request.userId === userId)
      .sort((left, right) => {
        const createdAtCompare =
          left.request.createdAt.localeCompare(
            right.request.createdAt
          );
        return createdAtCompare !== 0
          ? createdAtCompare
          : left.request.id.localeCompare(right.request.id);
      })
      .map(clone);
  }

  async findMutationReceipt(
    userIdInput: string,
    mutationIdInput: string
  ): Promise<PaperTradingMutationReceipt | null> {
    const userId = requireNonEmptyText(userIdInput, "userId");
    const mutationId = requireNonEmptyText(
      mutationIdInput,
      "mutationId"
    );
    const record = this.appliedMutations.get(
      mutationKey(userId, mutationId)
    );

    if (!record) return null;

    return {
      userId,
      mutationId,
      requestId: record.requestId,
      operationFingerprint: record.operationFingerprint,
      actionFingerprint: record.actionFingerprint,
      aggregate: clone(record.aggregate)
    };
  }

  async compareAndSet(
    mutationInput: PaperTradingMutation
  ): Promise<PaperTradingMutationResult> {
    const mutation = normalizeMutation(mutationInput);
    const fingerprint = stableSerialize(mutation);
    const appliedKey = mutationKey(
      mutation.userId,
      mutation.mutationId
    );
    const priorMutation = this.appliedMutations.get(appliedKey);

    if (priorMutation) {
      if (priorMutation.fingerprint !== fingerprint) {
        throw new TypeError(
          "mutationId was already applied with different paper trading data."
        );
      }

      return {
        status: "already_applied",
        aggregate: clone(priorMutation.aggregate)
      };
    }

    const current = this.aggregates.get(mutation.requestId);

    if (!current) {
      if (mutation.expectedRevision !== null) {
        return {
          status: "conflict",
          currentRevision: null
        };
      }

      const nextState = validatePaperTradingState(
        mutation.nextRequest,
        mutation.nextPosition
      );
      validatePaperTradingCreate(nextState);

      const aggregate: PaperTradingAggregate = {
        request: clone(nextState.request),
        position: clone(nextState.position),
        revision: 1
      };

      this.aggregates.set(mutation.requestId, aggregate);
      this.appliedMutations.set(appliedKey, {
        fingerprint,
        requestId: mutation.requestId,
        operationFingerprint: mutation.operationFingerprint,
        actionFingerprint: mutation.actionFingerprint,
        aggregate: clone(aggregate)
      });

      return {
        status: "applied",
        aggregate: clone(aggregate)
      };
    }

    if (current.request.userId !== mutation.userId) {
      return {
        status: "conflict",
        currentRevision: null
      };
    }

    const currentRevision = requireAggregateRevision(
      current.revision
    );

    if (
      mutation.expectedRevision === null ||
      mutation.expectedRevision !== currentRevision
    ) {
      return {
        status: "conflict",
        currentRevision
      };
    }

    if (currentRevision >= Number.MAX_SAFE_INTEGER) {
      throw new TypeError(
        "Paper trading aggregate revision cannot be incremented safely."
      );
    }

    const nextState = validatePaperTradingState(
      mutation.nextRequest,
      mutation.nextPosition
    );
    validatePaperTradingTransition(
      {
        request: current.request,
        position: current.position
      },
      nextState
    );

    const aggregate: PaperTradingAggregate = {
      request: clone(nextState.request),
      position: clone(nextState.position),
      revision: currentRevision + 1
    };

    this.aggregates.set(mutation.requestId, aggregate);
    this.appliedMutations.set(appliedKey, {
      fingerprint,
      requestId: mutation.requestId,
      operationFingerprint: mutation.operationFingerprint,
      actionFingerprint: mutation.actionFingerprint,
      aggregate: clone(aggregate)
    });

    return {
      status: "applied",
      aggregate: clone(aggregate)
    };
  }
}
