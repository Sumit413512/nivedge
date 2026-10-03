import { validatePaperFollowRequest } from "@/domain/paper-follow";
import type { PaperPosition } from "@/domain/paper-trading";
import { requireNonEmptyText } from "@/domain/validation";
import type {
  PaperTradingAggregate,
  PaperTradingMutation,
  PaperTradingMutationResult,
  PaperTradingRepository
} from "./repository";

interface AppliedMutationRecord {
  readonly fingerprint: string;
  readonly aggregate: PaperTradingAggregate;
}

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

function directionForRequest(
  request: ReturnType<typeof validatePaperFollowRequest>
): "long" | "short" {
  return request.orderDraft.side === "buy" ? "long" : "short";
}

function validatePositionBinding(
  request: ReturnType<typeof validatePaperFollowRequest>,
  position: PaperPosition | null
): void {
  if (position === null) {
    if (request.status === "active" || request.status === "completed") {
      throw new TypeError(
        "Active or completed paper follow requests require a paper position."
      );
    }
    return;
  }

  if (position.paperFollowRequestId !== request.id) {
    throw new TypeError(
      "Paper position paperFollowRequestId must match the request."
    );
  }
  if (position.opportunityVersionId !== request.opportunityVersionId) {
    throw new TypeError(
      "Paper position opportunityVersionId must match the request."
    );
  }
  if (position.quantity !== request.orderDraft.quantity) {
    throw new TypeError(
      "Paper position quantity must match the request."
    );
  }
  if (position.direction !== directionForRequest(request)) {
    throw new TypeError(
      "Paper position direction must match the request order side."
    );
  }

  const requestInstrument = request.orderDraft.instrument;
  const positionInstrument = position.instrument;
  if (
    requestInstrument.market !== positionInstrument.market ||
    requestInstrument.symbol !== positionInstrument.symbol ||
    requestInstrument.instrumentId !== positionInstrument.instrumentId ||
    requestInstrument.brokerInstrumentId !==
      positionInstrument.brokerInstrumentId
  ) {
    throw new TypeError(
      "Paper position instrument must match the request instrument."
    );
  }

  if (request.status === "active" && position.status !== "open") {
    throw new TypeError(
      "An active paper follow request requires an open paper position."
    );
  }
  if (request.status === "completed" && position.status !== "closed") {
    throw new TypeError(
      "A completed paper follow request requires a closed paper position."
    );
  }
  if (
    request.status !== "active" &&
    request.status !== "completed"
  ) {
    throw new TypeError(
      "A paper position may exist only for active or completed requests."
    );
  }
}

function normalizeMutation(
  mutation: PaperTradingMutation
): PaperTradingMutation {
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
  const nextRequest = validatePaperFollowRequest(
    mutation.nextRequest
  );

  if (nextRequest.id !== requestId) {
    throw new TypeError(
      "nextRequest.id must match mutation requestId."
    );
  }
  if (nextRequest.userId !== userId) {
    throw new TypeError(
      "nextRequest.userId must match mutation userId."
    );
  }

  validatePositionBinding(nextRequest, mutation.nextPosition);

  return {
    mutationId,
    userId,
    requestId,
    expectedRevision,
    nextRequest,
    nextPosition: mutation.nextPosition
  };
}

function stableSerialize(value: unknown): string {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }

  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .sort()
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

  async compareAndSet(
    mutationInput: PaperTradingMutation
  ): Promise<PaperTradingMutationResult> {
    const mutation = normalizeMutation(mutationInput);
    const fingerprint = stableSerialize(mutation);
    const priorMutation = this.appliedMutations.get(
      mutation.mutationId
    );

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

      const aggregate: PaperTradingAggregate = {
        request: clone(mutation.nextRequest),
        position: clone(mutation.nextPosition),
        revision: 1
      };

      this.aggregates.set(
        mutation.requestId,
        aggregate
      );
      this.appliedMutations.set(mutation.mutationId, {
        fingerprint,
        aggregate: clone(aggregate)
      });

      return {
        status: "applied",
        aggregate: clone(aggregate)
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

    if (current.request.userId !== mutation.userId) {
      return {
        status: "conflict",
        currentRevision
      };
    }

    const aggregate: PaperTradingAggregate = {
      request: clone(mutation.nextRequest),
      position: clone(mutation.nextPosition),
      revision: currentRevision + 1
    };

    this.aggregates.set(mutation.requestId, aggregate);
    this.appliedMutations.set(mutation.mutationId, {
      fingerprint,
      aggregate: clone(aggregate)
    });

    return {
      status: "applied",
      aggregate: clone(aggregate)
    };
  }
}
