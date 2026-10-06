import type { PaperFollowStatus } from "../../domain/paper-follow";
import {
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import type {
  CancelPaperTradingMutationInput,
  PreparePaperTradingMutationInput
} from "./commands";

export const paperTradeUserActions = [
  "start",
  "cancel",
  "close"
] as const;

export type PaperTradeUserAction =
  (typeof paperTradeUserActions)[number];

export interface PaperTradeActionEnvelope {
  readonly actionId: string;
  readonly requestId: string;
  readonly action: PaperTradeUserAction;
  readonly requestedAt: string;
}

export interface PaperTradePrepareActionPlan {
  readonly status: "ready";
  readonly kind: "prepare";
  readonly input: PreparePaperTradingMutationInput;
}

export interface PaperTradeCancelActionPlan {
  readonly status: "ready";
  readonly kind: "cancel";
  readonly input: CancelPaperTradingMutationInput;
}

export interface PaperTradeManualCloseActionPlan {
  readonly status: "market_evaluation_required";
  readonly kind: "close";
  readonly mutationId: string;
  readonly requestId: string;
  readonly exitReason: "manual";
  readonly requestedAt: string;
}

export interface PaperTradeActionNotAllowedPlan {
  readonly status: "not_allowed";
  readonly action: PaperTradeUserAction;
  readonly requestStatus: PaperFollowStatus;
}

export type PaperTradeUserActionPlan =
  | PaperTradePrepareActionPlan
  | PaperTradeCancelActionPlan
  | PaperTradeManualCloseActionPlan
  | PaperTradeActionNotAllowedPlan;

const actionsByStatus: Readonly<
  Record<PaperFollowStatus, readonly PaperTradeUserAction[]>
> = Object.freeze({
  draft: Object.freeze(["start", "cancel"]),
  awaiting_market_data: Object.freeze(["cancel"]),
  active: Object.freeze(["close"]),
  completed: Object.freeze([]),
  cancelled: Object.freeze([]),
  expired: Object.freeze([])
});

export function createPaperTradeActionEnvelope(
  input: PaperTradeActionEnvelope
): PaperTradeActionEnvelope {
  if (
    !(paperTradeUserActions as readonly string[]).includes(
      input.action
    )
  ) {
    throw new TypeError("Paper Trade action is not supported.");
  }

  return Object.freeze({
    actionId: requireNonEmptyText(input.actionId, "actionId"),
    requestId: requireNonEmptyText(
      input.requestId,
      "requestId"
    ),
    action: input.action,
    requestedAt: requireIso8601Timestamp(
      input.requestedAt,
      "requestedAt"
    )
  });
}

export function availablePaperTradeUserActions(
  status: PaperFollowStatus
): readonly PaperTradeUserAction[] {
  const actions = actionsByStatus[status];
  if (actions === undefined) {
    throw new TypeError("Paper Trade status is not supported.");
  }
  return actions;
}

export function planPaperTradeUserAction(
  requestStatus: PaperFollowStatus,
  envelopeInput: PaperTradeActionEnvelope
): PaperTradeUserActionPlan {
  const envelope = createPaperTradeActionEnvelope(
    envelopeInput
  );
  const available = availablePaperTradeUserActions(
    requestStatus
  );

  if (!available.includes(envelope.action)) {
    return {
      status: "not_allowed",
      action: envelope.action,
      requestStatus
    };
  }

  if (envelope.action === "start") {
    return {
      status: "ready",
      kind: "prepare",
      input: {
        mutationId: envelope.actionId,
        preparedAt: envelope.requestedAt
      }
    };
  }

  if (envelope.action === "cancel") {
    return {
      status: "ready",
      kind: "cancel",
      input: {
        mutationId: envelope.actionId,
        cancelledAt: envelope.requestedAt
      }
    };
  }

  return {
    status: "market_evaluation_required",
    kind: "close",
    mutationId: envelope.actionId,
    requestId: envelope.requestId,
    exitReason: "manual",
    requestedAt: envelope.requestedAt
  };
}
