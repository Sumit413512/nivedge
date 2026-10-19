import { requireNonEmptyText } from "../../domain/validation";
import {
  applyPaperTradingMutation,
  createPaperTradingOperationFingerprint,
  markPaperTradingAggregate,
  planCancelPaperTradingMutation,
  planClosePaperTradingMutation,
  planCreatePaperTradingMutation,
  planExpirePaperTradingMutation,
  planOpenPaperTradingMutation,
  planPreparePaperTradingMutation,
  type CancelPaperTradingMutationInput,
  type ClosePaperTradingMutationInput,
  type CreatePaperTradingMutationInput,
  type ExpirePaperTradingMutationInput,
  type MarkPaperTradingResult,
  type OpenPaperTradingMutationInput,
  type PreparePaperTradingMutationInput
} from "./commands";
import type {
  PaperTradingAggregate,
  PaperTradingMutationResult,
  PaperTradingRepository
} from "./repository";
import type { PaperMarkEvidence } from "../../domain/paper-trading";

export interface PaperTradingRequestScope {
  readonly userId: string;
  readonly requestId: string;
}

export interface PaperTradingNotFoundResult {
  readonly status: "not_found";
}

export type PaperTradingServiceMutationResult =
  | PaperTradingMutationResult
  | PaperTradingNotFoundResult;

export interface PaperTradingMarkSuccessResult {
  readonly status: "ok";
  readonly aggregate: PaperTradingAggregate;
  readonly result: MarkPaperTradingResult;
}

export type PaperTradingServiceMarkResult =
  | PaperTradingMarkSuccessResult
  | PaperTradingNotFoundResult;

function normalizeScope(
  scope: PaperTradingRequestScope
): PaperTradingRequestScope {
  return {
    userId: requireNonEmptyText(scope.userId, "userId"),
    requestId: requireNonEmptyText(scope.requestId, "requestId")
  };
}

async function findOwnedAggregate(
  repository: PaperTradingRepository,
  scopeInput: PaperTradingRequestScope
): Promise<PaperTradingAggregate | null> {
  const scope = normalizeScope(scopeInput);
  const aggregate = await repository.findByRequestId(scope.userId, scope.requestId);
  if (aggregate !== null) requireOwnedAggregate(aggregate, scope);
  return aggregate;
}

function requireOwnedAggregate(
  aggregate: PaperTradingAggregate,
  scope: PaperTradingRequestScope
): void {
  if (aggregate.request.userId !== scope.userId || aggregate.request.id !== scope.requestId) {
    throw new TypeError("Paper trading aggregate is outside the requested owner/request scope.");
  }
}

async function resolveAppliedReplay(
  repository: PaperTradingRepository,
  scopeInput: PaperTradingRequestScope,
  mutationIdInput: string,
  operationFingerprint: string
): Promise<PaperTradingMutationResult | null> {
  const scope = normalizeScope(scopeInput);
  const mutationId = requireNonEmptyText(
    mutationIdInput,
    "mutationId"
  );
  const receipt = await repository.findMutationReceipt(
    scope.userId,
    mutationId
  );

  if (receipt === null) return null;

  if (receipt.userId !== scope.userId || receipt.mutationId !== mutationId) {
    throw new TypeError("Paper trading receipt is outside the requested owner/mutation scope.");
  }

  if (
    receipt.requestId !== scope.requestId ||
    receipt.operationFingerprint !== operationFingerprint
  ) {
    throw new TypeError(
      "mutationId was already applied for a different paper trading operation."
    );
  }

  requireOwnedAggregate(receipt.aggregate, scope);
  return {
    status: "already_applied",
    aggregate: receipt.aggregate
  };
}

export async function executeCreatePaperTrading(
  repository: PaperTradingRepository,
  input: CreatePaperTradingMutationInput
): Promise<PaperTradingMutationResult> {
  const mutation = planCreatePaperTradingMutation(input);
  const replay = await resolveAppliedReplay(
    repository,
    {
      userId: mutation.userId,
      requestId: mutation.requestId
    },
    mutation.mutationId,
    requireNonEmptyText(
      mutation.operationFingerprint ?? "",
      "operationFingerprint"
    )
  );
  if (replay !== null) return replay;

  return applyPaperTradingMutation(repository, mutation);
}

export async function executePreparePaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  inputSource: PreparePaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const input = structuredClone(inputSource);
  const normalizedScope = normalizeScope(scope);
  const operationFingerprint = createPaperTradingOperationFingerprint(
    "prepare",
    normalizedScope.userId,
    normalizedScope.requestId,
    { preparedAt: input.preparedAt }
  );
  const replay = await resolveAppliedReplay(
    repository,
    normalizedScope,
    input.mutationId,
    operationFingerprint
  );
  if (replay !== null) return replay;

  const aggregate = await findOwnedAggregate(repository, normalizedScope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planPreparePaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function executeCancelPaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  inputSource: CancelPaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const input = structuredClone(inputSource);
  const normalizedScope = normalizeScope(scope);
  const operationFingerprint = createPaperTradingOperationFingerprint(
    "cancel",
    normalizedScope.userId,
    normalizedScope.requestId,
    { cancelledAt: input.cancelledAt }
  );
  const replay = await resolveAppliedReplay(
    repository,
    normalizedScope,
    input.mutationId,
    operationFingerprint
  );
  if (replay !== null) return replay;

  const aggregate = await findOwnedAggregate(repository, normalizedScope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planCancelPaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function executeExpirePaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  inputSource: ExpirePaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const input = structuredClone(inputSource);
  const normalizedScope = normalizeScope(scope);
  const operationFingerprint = createPaperTradingOperationFingerprint(
    "expire",
    normalizedScope.userId,
    normalizedScope.requestId,
    { expiredAt: input.expiredAt }
  );
  const replay = await resolveAppliedReplay(
    repository,
    normalizedScope,
    input.mutationId,
    operationFingerprint
  );
  if (replay !== null) return replay;

  const aggregate = await findOwnedAggregate(repository, normalizedScope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planExpirePaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function executeOpenPaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  inputSource: OpenPaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const input = structuredClone(inputSource);
  const normalizedScope = normalizeScope(scope);
  const operationFingerprint = createPaperTradingOperationFingerprint(
    "open",
    normalizedScope.userId,
    normalizedScope.requestId,
    {
    positionId: input.positionId,
    plan: input.plan,
    entryEvidence: input.entryEvidence
  }
  );
  const replay = await resolveAppliedReplay(
    repository,
    normalizedScope,
    input.mutationId,
    operationFingerprint
  );
  if (replay !== null) return replay;

  const aggregate = await findOwnedAggregate(repository, normalizedScope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planOpenPaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function executeClosePaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  inputSource: ClosePaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const input = structuredClone(inputSource);
  const normalizedScope = normalizeScope(scope);
  const operationFingerprint = createPaperTradingOperationFingerprint(
    "close",
    normalizedScope.userId,
    normalizedScope.requestId,
    {
    exitEvidence: input.exitEvidence,
    exitReason: input.exitReason
  }
  );
  const replay = await resolveAppliedReplay(
    repository,
    normalizedScope,
    input.mutationId,
    operationFingerprint
  );
  if (replay !== null) return replay;

  const aggregate = await findOwnedAggregate(repository, normalizedScope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planClosePaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function readPaperTradingMark(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  evidenceSource: PaperMarkEvidence
): Promise<PaperTradingServiceMarkResult> {
  const evidence = structuredClone(evidenceSource);
  const aggregate = await findOwnedAggregate(repository, scope);
  if (aggregate === null) return { status: "not_found" };

  return {
    status: "ok",
    aggregate,
    result: markPaperTradingAggregate(aggregate, evidence)
  };
}
