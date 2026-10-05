import type {
  CreatePaperJournalEntryInput,
  PaperTradeContext
} from "../../domain/paper-trade-context";
import type { PaperFollowRequest } from "../../domain/paper-follow";
import { requireNonEmptyText } from "../../domain/validation";
import {
  applyPaperJournalMutation,
  createPaperJournalOperationFingerprint,
  planAppendPaperJournalMutation,
  planCreatePaperJournalMutation,
  type AppendPaperJournalMutationInput
} from "./journal-commands";
import type {
  PaperJournalAggregate,
  PaperJournalMutationResult,
  PaperJournalRepository
} from "./journal-repository";

export interface PaperJournalRequestScope {
  readonly userId: string;
  readonly requestId: string;
}

export interface CreatePaperJournalServiceInput {
  readonly mutationId: string;
  readonly request: PaperFollowRequest;
}

export interface AppendPaperJournalServiceInput {
  readonly mutationId: string;
  readonly entry: CreatePaperJournalEntryInput;
}

export interface PaperJournalNotFoundResult {
  readonly status: "not_found";
}

export type PaperJournalServiceMutationResult =
  | PaperJournalMutationResult
  | PaperJournalNotFoundResult;

export interface PaperJournalReadSuccessResult {
  readonly status: "ok";
  readonly aggregate: PaperJournalAggregate;
  readonly context: PaperTradeContext;
}

export type PaperJournalReadResult =
  | PaperJournalReadSuccessResult
  | PaperJournalNotFoundResult;

function normalizeScope(
  scope: PaperJournalRequestScope
): PaperJournalRequestScope {
  return {
    userId: requireNonEmptyText(
      scope.userId,
      "userId"
    ),
    requestId: requireNonEmptyText(
      scope.requestId,
      "requestId"
    )
  };
}

async function resolveAppliedReplay(
  repository: PaperJournalRepository,
  scopeInput: PaperJournalRequestScope,
  mutationIdInput: string,
  operationFingerprint: string
): Promise<PaperJournalMutationResult | null> {
  const scope = normalizeScope(scopeInput);
  const mutationId = requireNonEmptyText(
    mutationIdInput,
    "mutationId"
  );
  const receipt =
    await repository.findMutationReceipt(
      scope.userId,
      mutationId
    );

  if (receipt === null) return null;

  if (
    receipt.requestId !== scope.requestId ||
    receipt.operationFingerprint !==
      operationFingerprint
  ) {
    throw new TypeError(
      "mutationId was already applied for a different paper journal operation."
    );
  }

  return {
    status: "already_applied",
    aggregate: receipt.aggregate
  };
}

export async function executeCreatePaperJournal(
  repository: PaperJournalRepository,
  input: CreatePaperJournalServiceInput
): Promise<PaperJournalMutationResult> {
  const mutation = planCreatePaperJournalMutation(
    input
  );
  const operationFingerprint =
    requireNonEmptyText(
      mutation.operationFingerprint ?? "",
      "operationFingerprint"
    );

  const replay = await resolveAppliedReplay(
    repository,
    {
      userId: mutation.userId,
      requestId: mutation.requestId
    },
    mutation.mutationId,
    operationFingerprint
  );

  if (replay !== null) return replay;

  return applyPaperJournalMutation(
    repository,
    mutation
  );
}

export async function executeAppendPaperJournal(
  repository: PaperJournalRepository,
  scopeInput: PaperJournalRequestScope,
  input: AppendPaperJournalServiceInput
): Promise<PaperJournalServiceMutationResult> {
  const scope = normalizeScope(scopeInput);
  const operationFingerprint =
    createPaperJournalOperationFingerprint(
      "append_entry",
      scope.userId,
      scope.requestId,
      { entry: input.entry }
    );

  const replay = await resolveAppliedReplay(
    repository,
    scope,
    input.mutationId,
    operationFingerprint
  );
  if (replay !== null) return replay;

  const aggregate =
    await repository.findByRequestId(
      scope.userId,
      scope.requestId
    );
  if (aggregate === null) {
    return { status: "not_found" };
  }

  const commandInput:
    AppendPaperJournalMutationInput = {
      mutationId: input.mutationId,
      entry: input.entry
    };

  const mutation =
    planAppendPaperJournalMutation(
      aggregate,
      commandInput
    );

  return applyPaperJournalMutation(
    repository,
    mutation
  );
}

export async function readPaperJournal(
  repository: PaperJournalRepository,
  scopeInput: PaperJournalRequestScope
): Promise<PaperJournalReadResult> {
  const scope = normalizeScope(scopeInput);
  const aggregate =
    await repository.findByRequestId(
      scope.userId,
      scope.requestId
    );

  if (aggregate === null) {
    return { status: "not_found" };
  }

  return {
    status: "ok",
    aggregate,
    context: aggregate.context
  };
}
