import {
  cancelPaperFollowRequest,
  createPaperFollowRequest,
  expirePaperFollowRequest,
  preparePaperFollowForMarketData,
  type CreatePaperFollowRequestInput,
  type PaperFillEvidence
} from "../../domain/paper-follow";
import {
  closePaperPosition,
  createPaperTradePlan,
  markPaperPosition,
  openPaperPosition,
  type PaperExitReason,
  type PaperMarkEvidence,
  type PaperPositionMark,
  type PaperTradePlanInput
} from "../../domain/paper-trading";
import { requireNonEmptyText } from "../../domain/validation";
import {
  validatePaperTradingState
} from "./aggregate";
import type {
  PaperTradingAggregate,
  PaperTradingMutation,
  PaperTradingRepository,
  PaperTradingMutationResult
} from "./repository";

export interface CreatePaperTradingMutationInput {
  readonly mutationId: string;
  readonly request: CreatePaperFollowRequestInput;
}

export interface PreparePaperTradingMutationInput {
  readonly mutationId: string;
  readonly preparedAt: string;
}

export interface CancelPaperTradingMutationInput {
  readonly mutationId: string;
  readonly cancelledAt: string;
}

export interface ExpirePaperTradingMutationInput {
  readonly mutationId: string;
  readonly expiredAt: string;
}

export interface OpenPaperTradingMutationInput {
  readonly mutationId: string;
  readonly positionId: string;
  readonly plan: PaperTradePlanInput;
  readonly entryEvidence: PaperFillEvidence;
}

export interface ClosePaperTradingMutationInput {
  readonly mutationId: string;
  readonly exitEvidence: PaperFillEvidence;
  readonly exitReason: PaperExitReason;
}

export interface MarkPaperTradingResult {
  readonly revision: number;
  readonly mark: PaperPositionMark;
}

function requireRevision(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      "Paper trading aggregate revision must be a positive safe integer."
    );
  }
  return value;
}

function validateAggregate(
  aggregate: PaperTradingAggregate
): PaperTradingAggregate {
  const state = validatePaperTradingState(
    aggregate.request,
    aggregate.position
  );

  return {
    request: state.request,
    position: state.position,
    revision: requireRevision(aggregate.revision)
  };
}

function mutationFrom(
  aggregateInput: PaperTradingAggregate,
  mutationIdInput: string,
  nextRequest: PaperTradingMutation["nextRequest"],
  nextPosition: PaperTradingMutation["nextPosition"]
): PaperTradingMutation {
  const aggregate = validateAggregate(aggregateInput);

  return {
    mutationId: requireNonEmptyText(
      mutationIdInput,
      "mutationId"
    ),
    userId: aggregate.request.userId,
    requestId: aggregate.request.id,
    expectedRevision: aggregate.revision,
    nextRequest,
    nextPosition
  };
}

export function planCreatePaperTradingMutation(
  input: CreatePaperTradingMutationInput
): PaperTradingMutation {
  const request = createPaperFollowRequest(input.request);

  return {
    mutationId: requireNonEmptyText(
      input.mutationId,
      "mutationId"
    ),
    userId: request.userId,
    requestId: request.id,
    expectedRevision: null,
    nextRequest: request,
    nextPosition: null
  };
}

export function planPreparePaperTradingMutation(
  aggregateInput: PaperTradingAggregate,
  input: PreparePaperTradingMutationInput
): PaperTradingMutation {
  const aggregate = validateAggregate(aggregateInput);
  const nextRequest = preparePaperFollowForMarketData(
    aggregate.request,
    input.preparedAt
  );

  return mutationFrom(
    aggregate,
    input.mutationId,
    nextRequest,
    null
  );
}

export function planCancelPaperTradingMutation(
  aggregateInput: PaperTradingAggregate,
  input: CancelPaperTradingMutationInput
): PaperTradingMutation {
  const aggregate = validateAggregate(aggregateInput);
  const nextRequest = cancelPaperFollowRequest(
    aggregate.request,
    input.cancelledAt
  );

  return mutationFrom(
    aggregate,
    input.mutationId,
    nextRequest,
    null
  );
}

export function planExpirePaperTradingMutation(
  aggregateInput: PaperTradingAggregate,
  input: ExpirePaperTradingMutationInput
): PaperTradingMutation {
  const aggregate = validateAggregate(aggregateInput);
  const nextRequest = expirePaperFollowRequest(
    aggregate.request,
    input.expiredAt
  );

  return mutationFrom(
    aggregate,
    input.mutationId,
    nextRequest,
    null
  );
}

export function planOpenPaperTradingMutation(
  aggregateInput: PaperTradingAggregate,
  input: OpenPaperTradingMutationInput
): PaperTradingMutation {
  const aggregate = validateAggregate(aggregateInput);

  if (aggregate.position !== null) {
    throw new TypeError(
      "Paper trading aggregate must not already contain a position before open."
    );
  }

  const plan = createPaperTradePlan(input.plan);
  const opened = openPaperPosition({
    id: requireNonEmptyText(input.positionId, "positionId"),
    request: aggregate.request,
    plan,
    entryEvidence: input.entryEvidence
  });

  return mutationFrom(
    aggregate,
    input.mutationId,
    opened.request,
    opened.position
  );
}

export function planClosePaperTradingMutation(
  aggregateInput: PaperTradingAggregate,
  input: ClosePaperTradingMutationInput
): PaperTradingMutation {
  const aggregate = validateAggregate(aggregateInput);

  if (aggregate.position === null) {
    throw new TypeError(
      "Paper trading aggregate requires an open position before close."
    );
  }

  const closed = closePaperPosition({
    request: aggregate.request,
    position: aggregate.position,
    exitEvidence: input.exitEvidence,
    exitReason: input.exitReason
  });

  return mutationFrom(
    aggregate,
    input.mutationId,
    closed.request,
    closed.position
  );
}

export function markPaperTradingAggregate(
  aggregateInput: PaperTradingAggregate,
  evidence: PaperMarkEvidence
): MarkPaperTradingResult {
  const aggregate = validateAggregate(aggregateInput);

  if (aggregate.position === null) {
    throw new TypeError(
      "Paper trading aggregate requires an open position before mark."
    );
  }

  return {
    revision: aggregate.revision,
    mark: markPaperPosition(aggregate.position, evidence)
  };
}

export async function applyPaperTradingMutation(
  repository: PaperTradingRepository,
  mutation: PaperTradingMutation
): Promise<PaperTradingMutationResult> {
  return repository.compareAndSet(mutation);
}
