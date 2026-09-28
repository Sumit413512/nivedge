import {
  createCanonicalOrderDraft,
  type CanonicalOrderDraft,
  type ExecutionConfirmation,
  type ExecutionIntent,
  type ExecutionIntentStatus
} from "./execution";
import type { LiveExecutionControlPermit } from "./execution-controls";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export const executionSubmissionAttemptStatuses = [
  "prepared",
  "dispatched",
  "broker_acknowledged",
  "rejected",
  "unknown_reconciling"
] as const;

export type ExecutionSubmissionAttemptStatus =
  (typeof executionSubmissionAttemptStatuses)[number];

export interface ExecutionSubmissionAttempt {
  readonly id: string;
  readonly executionIntentId: string;
  readonly confirmationId: string;
  readonly userId: string;
  readonly brokerConnectionId: string;
  readonly orderDraftVersion: number;
  readonly idempotencyReference: string;
  readonly orderSnapshot: CanonicalOrderDraft;
  readonly status: ExecutionSubmissionAttemptStatus;
  readonly preparedAt: string;
  readonly dispatchedAt?: string;
  readonly outcomeObservedAt?: string;
  readonly providerOrderId?: string;
  readonly providerRequestId?: string;
  readonly rejectionReason?: string;
  readonly lastReconciledAt?: string;
  readonly lastConflictReason?: string;
  readonly lastConflictCandidateProviderOrderIds?: readonly string[];
}

export type ExecutionSubmissionOutcome =
  | {
      readonly status: Extract<ExecutionIntentStatus, "broker_acknowledged">;
      readonly providerOrderId: string;
      readonly providerRequestId?: string;
      readonly acknowledgedAt: string;
    }
  | {
      readonly status: Extract<ExecutionIntentStatus, "rejected">;
      readonly providerOrderId?: string;
      readonly providerRequestId?: string;
      readonly rejectedAt: string;
      readonly rejectionReason: string;
    }
  | {
      readonly status: Extract<ExecutionIntentStatus, "unknown_reconciling">;
      readonly providerOrderId?: string;
      readonly providerRequestId?: string;
      readonly observedAt: string;
    };

export interface ExecutionSubmissionOutcomeResult {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
}

export interface ExecutionSubmissionCommand {
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly idempotencyReference: string;
  readonly providerCode: string;
  readonly controlReferences: readonly string[];
  readonly order: CanonicalOrderDraft;
}

export interface ExecutionSubmissionReconciliationContext {
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly idempotencyReference: string;
  readonly order: CanonicalOrderDraft;
  readonly submittedAt: string;
  readonly providerOrderId?: string;
  readonly providerRequestId?: string;
}

export const reconciledExecutionStatuses = [
  "broker_acknowledged",
  "partially_filled",
  "filled",
  "rejected",
  "cancelled"
] as const;

export type ReconciledExecutionStatus =
  (typeof reconciledExecutionStatuses)[number];

type NonRejectedReconciledExecutionStatus = Exclude<
  ReconciledExecutionStatus,
  "rejected"
>;

export type ExecutionSubmissionReconciliationOutcome =
  | {
      readonly resolution: "matched";
      readonly checkedAt: string;
      readonly providerOrderId: string;
      readonly providerRequestId?: string;
      readonly normalizedStatus: NonRejectedReconciledExecutionStatus;
    }
  | {
      readonly resolution: "matched";
      readonly checkedAt: string;
      readonly providerOrderId: string;
      readonly providerRequestId?: string;
      readonly normalizedStatus: Extract<ReconciledExecutionStatus, "rejected">;
      readonly rejectionReason: string;
    }
  | {
      readonly resolution: "still_unknown";
      readonly checkedAt: string;
    }
  | {
      readonly resolution: "conflict";
      readonly checkedAt: string;
      readonly conflictReason: string;
      readonly candidateProviderOrderIds: readonly string[];
    };

function requireReconciledExecutionStatus(
  value: string
): ReconciledExecutionStatus {
  if (!(reconciledExecutionStatuses as readonly string[]).includes(value)) {
    throw new TypeError("normalizedStatus is not supported.");
  }
  return value as ReconciledExecutionStatus;
}

function requirePositiveVersion(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer.`);
  }
  return value;
}

function requireOptionalText(
  value: string | undefined,
  name: string
): string | undefined {
  return value === undefined ? undefined : requireNonEmptyText(value, name);
}

function requireAttemptBinding(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt
): void {
  if (
    attempt.executionIntentId !== intent.id ||
    attempt.userId !== intent.userId ||
    attempt.brokerConnectionId !== intent.brokerConnectionId ||
    attempt.orderDraftVersion !== intent.orderDraftVersion
  ) {
    throw new TypeError(
      "Submission attempt does not match the exact intent/user/broker/order-draft version."
    );
  }
}

function requireAttemptStatus(
  attempt: ExecutionSubmissionAttempt,
  expected: ExecutionSubmissionAttemptStatus,
  action: string
): void {
  if (attempt.status !== expected) {
    throw new TypeError(
      `${action} is not allowed while submission attempt status=${attempt.status}.`
    );
  }
}

function requireAtOrAfter(
  value: string,
  lowerBound: string,
  name: string,
  lowerBoundName: string
): string {
  const normalized = requireIso8601Timestamp(value, name);
  if (
    iso8601TimestampMs(normalized, name) <
    iso8601TimestampMs(lowerBound, lowerBoundName)
  ) {
    throw new TypeError(`${name} cannot be earlier than ${lowerBoundName}.`);
  }
  return normalized;
}

function requireWithinIntentWindow(
  intent: ExecutionIntent,
  value: string,
  name: string
): string {
  const normalized = requireIso8601Timestamp(value, name);
  const atMs = iso8601TimestampMs(normalized, name);
  const createdAtMs = iso8601TimestampMs(intent.createdAt, "intent.createdAt");
  const expiresAtMs = iso8601TimestampMs(intent.expiresAt, "intent.expiresAt");

  if (atMs < createdAtMs) {
    throw new TypeError(`${name} cannot be earlier than intent.createdAt.`);
  }

  if (atMs >= expiresAtMs) {
    throw new TypeError(`${name} must be earlier than intent.expiresAt.`);
  }

  return normalized;
}

function deriveIdempotencyReference(
  intentId: string,
  orderDraftVersion: number,
  confirmationId: string
): string {
  return [
    "nivedge-submission-v1",
    intentId,
    String(orderDraftVersion),
    confirmationId
  ].join(":");
}

/**
 * Creates the durable logical submission identity from an already-consumed
 * confirmation. Repeating this pure construction with the same intent and
 * confirmation yields the same idempotencyReference, allowing persistence to
 * enforce one logical submission even across request retries.
 */
export function createExecutionSubmissionAttempt(
  intent: ExecutionIntent,
  confirmation: ExecutionConfirmation,
  attemptId: string
): ExecutionSubmissionAttempt {
  if (intent.status !== "submitting") {
    throw new TypeError(
      `createExecutionSubmissionAttempt is not allowed while execution intent status=${intent.status}.`
    );
  }

  if (confirmation.consumedAt === undefined) {
    throw new TypeError(
      "Execution confirmation must be consumed before a submission attempt can exist."
    );
  }

  if (
    confirmation.intentId !== intent.id ||
    confirmation.userId !== intent.userId ||
    confirmation.orderDraftVersion !== intent.orderDraftVersion
  ) {
    throw new TypeError(
      "Execution confirmation does not match the exact intent/user/order-draft version."
    );
  }

  const version = requirePositiveVersion(
    intent.orderDraftVersion,
    "intent.orderDraftVersion"
  );
  const intentId = requireNonEmptyText(intent.id, "intent.id");
  const confirmationId = requireNonEmptyText(
    confirmation.id,
    "confirmation.id"
  );
  const consumedAt = requireWithinIntentWindow(
    intent,
    confirmation.consumedAt,
    "confirmation.consumedAt"
  );
  const confirmedAt = requireWithinIntentWindow(
    intent,
    confirmation.confirmedAt,
    "confirmation.confirmedAt"
  );

  if (
    iso8601TimestampMs(consumedAt, "confirmation.consumedAt") <
    iso8601TimestampMs(confirmedAt, "confirmation.confirmedAt")
  ) {
    throw new TypeError(
      "confirmation.consumedAt cannot be earlier than confirmation.confirmedAt."
    );
  }

  requireNonEmptyText(
    confirmation.confirmationNonceHash,
    "confirmationNonceHash"
  );

  return {
    id: requireNonEmptyText(attemptId, "submissionAttempt.id"),
    executionIntentId: intentId,
    confirmationId,
    userId: requireNonEmptyText(intent.userId, "intent.userId"),
    brokerConnectionId: requireNonEmptyText(
      intent.brokerConnectionId,
      "intent.brokerConnectionId"
    ),
    orderDraftVersion: version,
    idempotencyReference: deriveIdempotencyReference(
      intentId,
      version,
      confirmationId
    ),
    orderSnapshot: createCanonicalOrderDraft(intent.orderDraft),
    status: "prepared",
    preparedAt: consumedAt
  };
}

/**
 * Marks the first and only outbound dispatch for this attempt. Once an attempt
 * is dispatched, no domain transition can return it to prepared.
 */
export function markExecutionSubmissionAttemptDispatched(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt,
  dispatchedAt: string
): ExecutionSubmissionAttempt {
  if (intent.status !== "submitting") {
    throw new TypeError(
      `markExecutionSubmissionAttemptDispatched is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(
    attempt,
    "prepared",
    "markExecutionSubmissionAttemptDispatched"
  );

  const normalizedDispatchedAt = requireAtOrAfter(
    dispatchedAt,
    attempt.preparedAt,
    "dispatchedAt",
    "attempt.preparedAt"
  );

  return {
    ...attempt,
    orderSnapshot: createCanonicalOrderDraft(attempt.orderSnapshot),
    idempotencyReference: requireNonEmptyText(
      attempt.idempotencyReference,
      "idempotencyReference"
    ),
    status: "dispatched",
    dispatchedAt: normalizedDispatchedAt
  };
}

/**
 * Builds the exact broker command from the already-dispatched durable attempt.
 * Callers must persist the dispatched state before sending this command.
 */
export function createExecutionSubmissionCommand(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt,
  permit: LiveExecutionControlPermit
): ExecutionSubmissionCommand {
  if (intent.status !== "submitting") {
    throw new TypeError(
      `createExecutionSubmissionCommand is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(
    attempt,
    "dispatched",
    "createExecutionSubmissionCommand"
  );

  if (attempt.dispatchedAt === undefined) {
    throw new TypeError("A dispatched submission attempt must retain dispatchedAt.");
  }

  if (!permit || permit.allowed !== true) {
    throw new TypeError(
      "A valid live execution control permit is required to create a broker submission command."
    );
  }

  if (
    permit.executionIntentId !== intent.id ||
    permit.brokerConnectionId !== intent.brokerConnectionId ||
    permit.opportunityVersionId !== intent.opportunityVersionId
  ) {
    throw new TypeError(
      "Live execution control permit does not match the exact intent/broker/opportunity binding."
    );
  }

  requireAtOrAfter(
    permit.evaluatedAt,
    attempt.dispatchedAt,
    "permit.evaluatedAt",
    "attempt.dispatchedAt"
  );

  if (!Array.isArray(permit.controlReferences) || permit.controlReferences.length !== 4) {
    throw new TypeError(
      "Live execution control permit must retain all four control references."
    );
  }

  const controlReferences = permit.controlReferences.map((reference, index) =>
    requireNonEmptyText(reference, `controlReferences[${index}]`)
  );

  return {
    executionIntentId: requireNonEmptyText(
      attempt.executionIntentId,
      "executionIntentId"
    ),
    submissionAttemptId: requireNonEmptyText(
      attempt.id,
      "submissionAttemptId"
    ),
    idempotencyReference: requireNonEmptyText(
      attempt.idempotencyReference,
      "idempotencyReference"
    ),
    providerCode: requireNonEmptyText(permit.providerCode, "providerCode"),
    controlReferences,
    order: createCanonicalOrderDraft(attempt.orderSnapshot)
  };
}

/**
 * Applies only a normalized authoritative/ambiguous broker outcome to the one
 * dispatched attempt. Acknowledgement is not fill evidence. Unknown outcomes
 * remain non-retry-safe until reconciliation resolves them.
 */
export function applyExecutionSubmissionOutcome(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt,
  outcome: ExecutionSubmissionOutcome
): ExecutionSubmissionOutcomeResult {
  if (intent.status !== "submitting") {
    throw new TypeError(
      `applyExecutionSubmissionOutcome is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(attempt, "dispatched", "applyExecutionSubmissionOutcome");

  if (attempt.dispatchedAt === undefined) {
    throw new TypeError("A dispatched submission attempt must retain dispatchedAt.");
  }

  const providerRequestId = requireOptionalText(
    outcome.providerRequestId,
    "providerRequestId"
  );
  const providerOrderId = requireOptionalText(
    outcome.providerOrderId,
    "providerOrderId"
  );

  switch (outcome.status) {
    case "broker_acknowledged": {
      const acknowledgedAt = requireAtOrAfter(
        outcome.acknowledgedAt,
        attempt.dispatchedAt,
        "acknowledgedAt",
        "attempt.dispatchedAt"
      );

      return {
        intent: {
          ...intent,
          status: "broker_acknowledged"
        },
        attempt: {
          ...attempt,
          status: "broker_acknowledged",
          outcomeObservedAt: acknowledgedAt,
          providerOrderId: requireNonEmptyText(
            outcome.providerOrderId,
            "providerOrderId"
          ),
          ...(providerRequestId === undefined ? {} : { providerRequestId })
        }
      };
    }

    case "rejected": {
      const rejectedAt = requireAtOrAfter(
        outcome.rejectedAt,
        attempt.dispatchedAt,
        "rejectedAt",
        "attempt.dispatchedAt"
      );

      return {
        intent: {
          ...intent,
          status: "rejected"
        },
        attempt: {
          ...attempt,
          status: "rejected",
          outcomeObservedAt: rejectedAt,
          rejectionReason: requireNonEmptyText(
            outcome.rejectionReason,
            "rejectionReason"
          ),
          ...(providerOrderId === undefined ? {} : { providerOrderId }),
          ...(providerRequestId === undefined ? {} : { providerRequestId })
        }
      };
    }

    case "unknown_reconciling": {
      const observedAt = requireAtOrAfter(
        outcome.observedAt,
        attempt.dispatchedAt,
        "observedAt",
        "attempt.dispatchedAt"
      );

      return {
        intent: {
          ...intent,
          status: "unknown_reconciling"
        },
        attempt: {
          ...attempt,
          status: "unknown_reconciling",
          outcomeObservedAt: observedAt,
          ...(providerOrderId === undefined ? {} : { providerOrderId }),
          ...(providerRequestId === undefined ? {} : { providerRequestId })
        }
      };
    }

    default:
      throw new TypeError("submission outcome status is not supported.");
  }
}

/**
 * Produces reconciliation evidence only from an ambiguous dispatched attempt.
 * It deliberately exposes the original canonical order and stable idempotency
 * reference rather than requiring a provider order ID that may never have been
 * returned after a timeout.
 */
export function createExecutionSubmissionReconciliationContext(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt
): ExecutionSubmissionReconciliationContext {
  if (intent.status !== "unknown_reconciling") {
    throw new TypeError(
      `createExecutionSubmissionReconciliationContext is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(
    attempt,
    "unknown_reconciling",
    "createExecutionSubmissionReconciliationContext"
  );

  if (attempt.dispatchedAt === undefined) {
    throw new TypeError(
      "An unknown submission attempt must retain its original dispatchedAt."
    );
  }

  return {
    executionIntentId: requireNonEmptyText(
      attempt.executionIntentId,
      "executionIntentId"
    ),
    submissionAttemptId: requireNonEmptyText(
      attempt.id,
      "submissionAttemptId"
    ),
    idempotencyReference: requireNonEmptyText(
      attempt.idempotencyReference,
      "idempotencyReference"
    ),
    order: createCanonicalOrderDraft(attempt.orderSnapshot),
    submittedAt: requireIso8601Timestamp(
      attempt.dispatchedAt,
      "attempt.dispatchedAt"
    ),
    ...(attempt.providerOrderId === undefined
      ? {}
      : {
          providerOrderId: requireNonEmptyText(
            attempt.providerOrderId,
            "providerOrderId"
          )
        }),
    ...(attempt.providerRequestId === undefined
      ? {}
      : {
          providerRequestId: requireNonEmptyText(
            attempt.providerRequestId,
            "providerRequestId"
          )
        })
  };
}


function requireReconciliationCheckedAt(
  attempt: ExecutionSubmissionAttempt,
  checkedAt: string
): string {
  const lowerBound =
    attempt.lastReconciledAt ??
    attempt.outcomeObservedAt ??
    attempt.dispatchedAt;

  if (lowerBound === undefined) {
    throw new TypeError(
      "An unknown submission attempt must retain dispatch/outcome timing evidence."
    );
  }

  return requireAtOrAfter(
    checkedAt,
    lowerBound,
    "checkedAt",
    attempt.lastReconciledAt === undefined
      ? attempt.outcomeObservedAt === undefined
        ? "attempt.dispatchedAt"
        : "attempt.outcomeObservedAt"
      : "attempt.lastReconciledAt"
  );
}

function requireProviderIdentityConsistency(
  existing: string | undefined,
  next: string | undefined,
  name: string
): string | undefined {
  const normalizedExisting = requireOptionalText(existing, `attempt.${name}`);
  const normalizedNext = requireOptionalText(next, name);

  if (
    normalizedExisting !== undefined &&
    normalizedNext !== undefined &&
    normalizedExisting !== normalizedNext
  ) {
    throw new TypeError(
      `${name} conflicts with provider identity already recorded on the submission attempt.`
    );
  }

  return normalizedNext ?? normalizedExisting;
}

function normalizeConflictCandidateProviderOrderIds(
  values: readonly string[]
): readonly string[] {
  if (!Array.isArray(values) || values.length === 0) {
    throw new TypeError(
      "candidateProviderOrderIds must contain at least one provider order ID."
    );
  }

  const normalized = values.map((value, index) =>
    requireNonEmptyText(value, `candidateProviderOrderIds[${index}]`)
  );

  return [...new Set(normalized)];
}

/**
 * Applies a reconciliation result only while both the intent and durable
 * submission attempt remain unknown. still_unknown/conflict never re-open
 * submission; matched resolves to an explicit normalized broker state.
 */
export function applyExecutionSubmissionReconciliationOutcome(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt,
  outcome: ExecutionSubmissionReconciliationOutcome
): ExecutionSubmissionOutcomeResult {
  if (intent.status !== "unknown_reconciling") {
    throw new TypeError(
      `applyExecutionSubmissionReconciliationOutcome is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(
    attempt,
    "unknown_reconciling",
    "applyExecutionSubmissionReconciliationOutcome"
  );

  const checkedAt = requireReconciliationCheckedAt(
    attempt,
    outcome.checkedAt
  );

  switch (outcome.resolution) {
    case "still_unknown":
      return {
        intent,
        attempt: {
          ...attempt,
          lastReconciledAt: checkedAt
        }
      };

    case "conflict": {
      const candidateProviderOrderIds =
        normalizeConflictCandidateProviderOrderIds(
          outcome.candidateProviderOrderIds
        );

      return {
        intent,
        attempt: {
          ...attempt,
          lastReconciledAt: checkedAt,
          lastConflictReason: requireNonEmptyText(
            outcome.conflictReason,
            "conflictReason"
          ),
          lastConflictCandidateProviderOrderIds:
            candidateProviderOrderIds
        }
      };
    }

    case "matched": {
      const normalizedStatus = requireReconciledExecutionStatus(
        outcome.normalizedStatus
      );
      const providerOrderId = requireNonEmptyText(
        outcome.providerOrderId,
        "providerOrderId"
      );
      const consistentProviderOrderId =
        requireProviderIdentityConsistency(
          attempt.providerOrderId,
          providerOrderId,
          "providerOrderId"
        ) ?? providerOrderId;
      const providerRequestId = requireProviderIdentityConsistency(
        attempt.providerRequestId,
        outcome.providerRequestId,
        "providerRequestId"
      );

      if (outcome.normalizedStatus === "rejected") {
        const rejectionReason = requireNonEmptyText(
          outcome.rejectionReason,
          "rejectionReason"
        );

        return {
          intent: {
            ...intent,
            status: "rejected"
          },
          attempt: {
            ...attempt,
            status: "rejected",
            lastReconciledAt: checkedAt,
            providerOrderId: consistentProviderOrderId,
            ...(providerRequestId === undefined
              ? {}
              : { providerRequestId }),
            rejectionReason
          }
        };
      }

      return {
        intent: {
          ...intent,
          status: normalizedStatus
        },
        attempt: {
          ...attempt,
          status: "broker_acknowledged",
          lastReconciledAt: checkedAt,
          providerOrderId: consistentProviderOrderId,
          ...(providerRequestId === undefined
            ? {}
            : { providerRequestId })
        }
      };
    }

    default:
      throw new TypeError("reconciliation resolution is not supported.");
  }
}
