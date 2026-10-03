import { requireNonEmptyText } from "../../domain/validation";
import {
  applyPaperTradingMutation,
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
  return repository.findByRequestId(scope.userId, scope.requestId);
}

export async function executeCreatePaperTrading(
  repository: PaperTradingRepository,
  input: CreatePaperTradingMutationInput
): Promise<PaperTradingMutationResult> {
  const mutation = planCreatePaperTradingMutation(input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function executePreparePaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  input: PreparePaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const aggregate = await findOwnedAggregate(repository, scope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planPreparePaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function executeCancelPaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  input: CancelPaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const aggregate = await findOwnedAggregate(repository, scope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planCancelPaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function executeExpirePaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  input: ExpirePaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const aggregate = await findOwnedAggregate(repository, scope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planExpirePaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function executeOpenPaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  input: OpenPaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const aggregate = await findOwnedAggregate(repository, scope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planOpenPaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function executeClosePaperTrading(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  input: ClosePaperTradingMutationInput
): Promise<PaperTradingServiceMutationResult> {
  const aggregate = await findOwnedAggregate(repository, scope);
  if (aggregate === null) return { status: "not_found" };

  const mutation = planClosePaperTradingMutation(aggregate, input);
  return applyPaperTradingMutation(repository, mutation);
}

export async function readPaperTradingMark(
  repository: PaperTradingRepository,
  scope: PaperTradingRequestScope,
  evidence: PaperMarkEvidence
): Promise<PaperTradingServiceMarkResult> {
  const aggregate = await findOwnedAggregate(repository, scope);
  if (aggregate === null) return { status: "not_found" };

  return {
    status: "ok",
    aggregate,
    result: markPaperTradingAggregate(aggregate, evidence)
  };
}
