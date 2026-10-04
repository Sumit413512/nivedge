import {
  appendPaperJournalEntry,
  createPaperTradeContext,
  type CreatePaperJournalEntryInput
} from "../../domain/paper-trade-context";
import type { PaperFollowRequest } from "../../domain/paper-follow";
import { requireNonEmptyText } from "../../domain/validation";
import type {
  PaperJournalAggregate,
  PaperJournalMutation,
  PaperJournalMutationResult,
  PaperJournalRepository
} from "./journal-repository";

export const paperJournalOperationKinds = [
  "create_context",
  "append_entry"
] as const;

export type PaperJournalOperationKind =
  (typeof paperJournalOperationKinds)[number];

export interface CreatePaperJournalMutationInput {
  readonly mutationId: string;
  readonly request: PaperFollowRequest;
}

export interface AppendPaperJournalMutationInput {
  readonly mutationId: string;
  readonly entry: CreatePaperJournalEntryInput;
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
        "Paper journal operation contains a non-serializable value."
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
    "Paper journal operation contains a non-serializable value."
  );
}

export function createPaperJournalOperationFingerprint(
  kind: PaperJournalOperationKind,
  userIdInput: string,
  requestIdInput: string,
  payload: unknown
): string {
  const userId = requireNonEmptyText(
    userIdInput,
    "userId"
  );
  const requestId = requireNonEmptyText(
    requestIdInput,
    "requestId"
  );

  return `paper-journal-operation-v1:${stableSerialize({
    kind,
    userId,
    requestId,
    payload
  })}`;
}

export function planCreatePaperJournalMutation(
  input: CreatePaperJournalMutationInput
): PaperJournalMutation {
  const context = createPaperTradeContext(
    input.request
  );

  return {
    mutationId: requireNonEmptyText(
      input.mutationId,
      "mutationId"
    ),
    userId: context.userId,
    requestId: context.paperFollowRequestId,
    operationFingerprint:
      createPaperJournalOperationFingerprint(
        "create_context",
        context.userId,
        context.paperFollowRequestId,
        { context }
      ),
    expectedRevision: null,
    nextContext: context
  };
}

export function planAppendPaperJournalMutation(
  aggregate: PaperJournalAggregate,
  input: AppendPaperJournalMutationInput
): PaperJournalMutation {
  const nextContext = appendPaperJournalEntry(
    aggregate.context,
    input.entry
  );

  return {
    mutationId: requireNonEmptyText(
      input.mutationId,
      "mutationId"
    ),
    userId: aggregate.context.userId,
    requestId:
      aggregate.context.paperFollowRequestId,
    operationFingerprint:
      createPaperJournalOperationFingerprint(
        "append_entry",
        aggregate.context.userId,
        aggregate.context.paperFollowRequestId,
        { entry: input.entry }
      ),
    expectedRevision: aggregate.revision,
    nextContext
  };
}

export async function applyPaperJournalMutation(
  repository: PaperJournalRepository,
  mutation: PaperJournalMutation
): Promise<PaperJournalMutationResult> {
  return repository.compareAndSet(mutation);
}
