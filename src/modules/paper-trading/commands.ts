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
  readonly actionFingerprint?: string;
}

export interface CancelPaperTradingMutationInput {
  readonly mutationId: string;
  readonly cancelledAt: string;
  readonly actionFingerprint?: string;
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
  readonly actionFingerprint?: string;
}

export interface MarkPaperTradingResult {
  readonly revision: number;
  readonly mark: PaperPositionMark;
}

export const paperTradingOperationKinds = [
  "create",
  "prepare",
  "cancel",
  "expire",
  "open",
  "close"
] as const;

export type PaperTradingOperationKind =
  (typeof paperTradingOperationKinds)[number];

function stableSerializeOperation(value: unknown): string {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) {
      throw new TypeError(
        "Paper trading operation contains a non-serializable value."
      );
    }
    return serialized;
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableSerializeOperation).join(",")}]`;
  }

  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    const keys = Object.keys(object)
      .filter((key) => object[key] !== undefined)
      .sort();

    return `{${keys
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableSerializeOperation(object[key])}`
      )
      .join(",")}}`;
  }

  throw new TypeError(
    "Paper trading operation contains a non-serializable value."
  );
}

export function createPaperTradingOperationFingerprint(
  kind: PaperTradingOperationKind,
  userIdInput: string,
  requestIdInput: string,
  payload: unknown
): string {
  const userId = requireNonEmptyText(userIdInput, "userId");
  const requestId = requireNonEmptyText(requestIdInput, "requestId");

  return `paper-trading-operation-v1:${stableSerializeOperation({
    kind,
    userId,
    requestId,
    payload
  })}`;
}

function requireRevision(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      "Paper trading aggregate revision must be a positive safe integer."
    );
  }
  return value;
}

function optionalFingerprint(
  value: string | undefined,
  name: string
): string | undefined {
  return value === undefined
    ? undefined
    : requireNonEmptyText(value, name);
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
  operationFingerprint: string,
  nextRequest: PaperTradingMutation["nextRequest"],
  nextPosition: PaperTradingMutation["nextPosition"],
  actionFingerprintInput?: string
): PaperTradingMutation {
  const aggregate = validateAggregate(aggregateInput);
  const actionFingerprint = optionalFingerprint(
    actionFingerprintInput,
    "actionFingerprint"
  );

  return {
    mutationId: requireNonEmptyText(
      mutationIdInput,
      "mutationId"
    ),
    userId: aggregate.request.userId,
    requestId: aggregate.request.id,
    operationFingerprint: requireNonEmptyText(
      operationFingerprint,
      "operationFingerprint"
    ),
    actionFingerprint,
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
    operationFingerprint: createPaperTradingOperationFingerprint(
      "create",
      request.userId,
      request.id,
      { request }
    ),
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
    createPaperTradingOperationFingerprint(
      "prepare",
      aggregate.request.userId,
      aggregate.request.id,
      { preparedAt: input.preparedAt }
    ),
    nextRequest,
    null,
    input.actionFingerprint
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
    createPaperTradingOperationFingerprint(
      "cancel",
      aggregate.request.userId,
      aggregate.request.id,
      { cancelledAt: input.cancelledAt }
    ),
    nextRequest,
    null,
    input.actionFingerprint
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
    createPaperTradingOperationFingerprint(
      "expire",
      aggregate.request.userId,
      aggregate.request.id,
      { expiredAt: input.expiredAt }
    ),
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
    createPaperTradingOperationFingerprint(
      "open",
      aggregate.request.userId,
      aggregate.request.id,
      {
        positionId: input.positionId,
        plan: input.plan,
        entryEvidence: input.entryEvidence
      }
    ),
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
    createPaperTradingOperationFingerprint(
      "close",
      aggregate.request.userId,
      aggregate.request.id,
      {
        exitEvidence: input.exitEvidence,
        exitReason: input.exitReason
      }
    ),
    closed.request,
    closed.position,
    input.actionFingerprint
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
