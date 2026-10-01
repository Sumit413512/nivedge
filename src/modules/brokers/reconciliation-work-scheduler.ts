/// <reference types="node" />
import { createHash } from "node:crypto";
import type { ExecutionIntent } from "../../domain/execution";
import {
  createExecutionSubmissionReconciliationContext,
  type ExecutionSubmissionAttempt,
  type ExecutionSubmissionReconciliationContext,
  type ReconciledExecutionStatus
} from "../../domain/execution-submission";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import {
  applyProviderReconciliationCycleObservation,
  prepareProviderReconciliationCycle,
  type PreparedProviderReconciliationCycle,
  type ProviderReconciliationCycleApplication
} from "./reconciliation-cycle";
import type { ProviderReconciliationObservation } from "./reconciliation-normalizer";
import type { ProviderCallbackReconciliationTrigger } from "./reconciliation-trigger-normalizer";
import type { ProviderCredentialBinding } from "./submission-transport-plan";

export type ProviderReconciliationRequestReason =
  | "ambiguous_submission_recovery"
  | "periodic_recheck"
  | "manual_recheck"
  | "provider_callback";

type NonCallbackReconciliationRequestReason = Exclude<
  ProviderReconciliationRequestReason,
  "provider_callback"
>;

export type ProviderReconciliationScheduleRequest =
  | {
      readonly reason: NonCallbackReconciliationRequestReason;
      readonly requestReference: string;
      readonly requestedAt: string;
    }
  | {
      readonly reason: "provider_callback";
      readonly requestedAt: string;
      readonly callbackTrigger: ProviderCallbackReconciliationTrigger;
    };

export interface ProviderReconciliationSchedulingPolicy {
  readonly policyReference: string;
  /**
   * Applies only to non-callback server/manual/periodic requests after a prior
   * completed reconciliation. New callback fingerprints are not delayed by
   * this window because the callback may represent new provider-side activity.
   */
  readonly minimumServerRepeatIntervalSeconds: number;
}

export type ProviderReconciliationWorkStatus =
  | "scheduled"
  | "running"
  | "completed";

export interface ProviderReconciliationOutcomeSummary {
  readonly resolution: "matched" | "still_unknown" | "conflict";
  readonly normalizedStatus?: ReconciledExecutionStatus;
}

export interface ProviderReconciliationWorkItem {
  readonly workReference: string;
  readonly identityReference: string;
  readonly deduplicationKey: string;
  readonly requestReference: string;
  readonly requestReason: ProviderReconciliationRequestReason;
  readonly requestedAt: string;
  readonly scheduledAt: string;
  readonly status: ProviderReconciliationWorkStatus;
  readonly policyReference: string;
  readonly cycle: PreparedProviderReconciliationCycle;
  readonly startedAt?: string;
  readonly completedAt?: string;
  readonly outcomeSummary?: ProviderReconciliationOutcomeSummary;
}

export type ProviderReconciliationAuditEventType =
  | "reconciliation_work_scheduled"
  | "reconciliation_work_deduplicated"
  | "reconciliation_work_deferred"
  | "reconciliation_work_started"
  | "reconciliation_work_completed";

export interface ProviderReconciliationAuditEnvelope {
  readonly auditVersion: "nivedge-reconciliation-audit-v1";
  readonly auditReference: string;
  readonly eventType: ProviderReconciliationAuditEventType;
  readonly occurredAt: string;
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly brokerConnectionId: string;
  readonly providerCode: string;
  readonly providerCorrelationReference: string;
  readonly requestReference: string;
  readonly requestReason: ProviderReconciliationRequestReason;
  readonly policyReference: string;
  readonly identityReference: string;
  readonly deduplicationKey: string;
  readonly workReference?: string;
  readonly cycleReference?: string;
  readonly callbackTriggerReference?: string;
  readonly callbackPayloadFingerprint?: string;
  readonly duplicateOfWorkReference?: string;
  readonly decisionReason?: string;
  readonly outcomeResolution?: "matched" | "still_unknown" | "conflict";
  readonly normalizedStatus?: ReconciledExecutionStatus;
  readonly authoritativeExecutionEvidence: false;
  readonly automaticResubmissionAllowed: false;
}

export type ProviderReconciliationScheduleDecision =
  | {
      readonly disposition: "scheduled";
      readonly workItem: ProviderReconciliationWorkItem;
      readonly audit: ProviderReconciliationAuditEnvelope;
    }
  | {
      readonly disposition: "deduplicated";
      readonly reason:
        | "exact_callback_duplicate"
        | "exact_request_duplicate"
        | "reconciliation_in_flight"
        | "recent_reconciliation_completed";
      readonly duplicateOfWorkReference: string;
      readonly audit: ProviderReconciliationAuditEnvelope;
    }
  | {
      readonly disposition: "deferred";
      readonly reason:
        | "provider_mismatch"
        | "provider_order_id_mismatch"
        | "provider_correlation_mismatch"
        | "insufficient_callback_binding";
      readonly audit: ProviderReconciliationAuditEnvelope;
    };

export interface StartedProviderReconciliationWork {
  readonly workItem: ProviderReconciliationWorkItem;
  readonly audit: ProviderReconciliationAuditEnvelope;
}

export interface CompletedProviderReconciliationWork {
  readonly workItem: ProviderReconciliationWorkItem;
  readonly application: ProviderReconciliationCycleApplication;
  readonly audit: ProviderReconciliationAuditEnvelope;
}

function hashParts(namespace: string, parts: readonly string[]): string {
  const hash = createHash("sha256");
  hash.update(namespace, "utf8");

  for (const part of parts) {
    hash.update("\u0000", "utf8");
    hash.update(part, "utf8");
  }

  return hash.digest("hex");
}

function requireNonNegativeSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${name} must be a non-negative safe integer.`);
  }

  return value;
}

function requireSupportedRequestReason(
  value: string
): ProviderReconciliationRequestReason {
  if (
    value !== "ambiguous_submission_recovery" &&
    value !== "periodic_recheck" &&
    value !== "manual_recheck" &&
    value !== "provider_callback"
  ) {
    throw new TypeError("requestReason is not supported.");
  }

  return value;
}

function requireSupportedWorkStatus(
  value: string
): ProviderReconciliationWorkStatus {
  if (
    value !== "scheduled" &&
    value !== "running" &&
    value !== "completed"
  ) {
    throw new TypeError("workItem.status is not supported.");
  }

  return value;
}

function createIdentityReference(
  reconciliation: ExecutionSubmissionReconciliationContext
): string {
  return `nivedge-reconciliation-identity-v1:${hashParts(
    "nivedge-reconciliation-identity-v1",
    [
      requireNonEmptyText(
        reconciliation.executionIntentId,
        "reconciliation.executionIntentId"
      ),
      requireNonEmptyText(
        reconciliation.submissionAttemptId,
        "reconciliation.submissionAttemptId"
      ),
      requireNonEmptyText(
        reconciliation.brokerConnectionId,
        "reconciliation.brokerConnectionId"
      ),
      requireNonEmptyText(
        reconciliation.providerCode,
        "reconciliation.providerCode"
      ),
      requireNonEmptyText(
        reconciliation.providerCorrelationReference,
        "reconciliation.providerCorrelationReference"
      )
    ]
  )}`;
}

function normalizeRequest(input: {
  readonly request: ProviderReconciliationScheduleRequest;
  readonly durableReconciliation: ExecutionSubmissionReconciliationContext;
}): {
  readonly requestReference: string;
  readonly requestReason: ProviderReconciliationRequestReason;
  readonly requestedAt: string;
  readonly callbackTrigger?: ProviderCallbackReconciliationTrigger;
} {
  const requestedAt = requireIso8601Timestamp(
    input.request.requestedAt,
    "request.requestedAt"
  );

  if (input.request.reason === "provider_callback") {
    const trigger = input.request.callbackTrigger;

    if (trigger.providerCode !== input.durableReconciliation.providerCode) {
      // The callback planner will return the precise fail-closed defer reason.
      return {
        requestReference: requireNonEmptyText(
          trigger.triggerReference,
          "callbackTrigger.triggerReference"
        ),
        requestReason: "provider_callback",
        requestedAt,
        callbackTrigger: trigger
      };
    }

    const receivedAt = requireIso8601Timestamp(
      trigger.receivedAt,
      "callbackTrigger.receivedAt"
    );
    if (
      iso8601TimestampMs(requestedAt, "request.requestedAt") <
      iso8601TimestampMs(receivedAt, "callbackTrigger.receivedAt")
    ) {
      throw new TypeError(
        "request.requestedAt cannot be earlier than callbackTrigger.receivedAt."
      );
    }

    return {
      requestReference: requireNonEmptyText(
        trigger.triggerReference,
        "callbackTrigger.triggerReference"
      ),
      requestReason: "provider_callback",
      requestedAt,
      callbackTrigger: trigger
    };
  }

  return {
    requestReference: requireNonEmptyText(
      input.request.requestReference,
      "request.requestReference"
    ),
    requestReason: input.request.reason,
    requestedAt
  };
}

function createDeduplicationKey(input: {
  readonly identityReference: string;
  readonly requestReason: ProviderReconciliationRequestReason;
  readonly callbackTrigger?: ProviderCallbackReconciliationTrigger;
}): string {
  if (input.requestReason === "provider_callback") {
    if (input.callbackTrigger === undefined) {
      throw new TypeError(
        "provider_callback reconciliation request requires callbackTrigger."
      );
    }

    return `nivedge-reconciliation-dedup-v1:callback:${hashParts(
      "nivedge-reconciliation-dedup-v1:callback",
      [
        input.identityReference,
        requireNonEmptyText(
          input.callbackTrigger.payloadFingerprint,
          "callbackTrigger.payloadFingerprint"
        )
      ]
    )}`;
  }

  return `nivedge-reconciliation-dedup-v1:identity:${hashParts(
    "nivedge-reconciliation-dedup-v1:identity",
    [input.identityReference]
  )}`;
}

function createWorkReference(input: {
  readonly identityReference: string;
  readonly requestReference: string;
}): string {
  return `nivedge-reconciliation-work-v1:${hashParts(
    "nivedge-reconciliation-work-v1",
    [input.identityReference, input.requestReference]
  )}`;
}

function createAuditReference(input: {
  readonly eventType: ProviderReconciliationAuditEventType;
  readonly occurredAt: string;
  readonly identityReference: string;
  readonly requestReference: string;
  readonly workReference?: string;
  readonly discriminator?: string;
}): string {
  return `nivedge-reconciliation-audit-v1:${hashParts(
    "nivedge-reconciliation-audit-v1",
    [
      input.eventType,
      input.occurredAt,
      input.identityReference,
      input.requestReference,
      input.workReference ?? "",
      input.discriminator ?? ""
    ]
  )}`;
}

function createAuditEnvelope(input: {
  readonly eventType: ProviderReconciliationAuditEventType;
  readonly occurredAt: string;
  readonly reconciliation: ExecutionSubmissionReconciliationContext;
  readonly requestReference: string;
  readonly requestReason: ProviderReconciliationRequestReason;
  readonly policyReference: string;
  readonly identityReference: string;
  readonly deduplicationKey: string;
  readonly workReference?: string;
  readonly cycle?: PreparedProviderReconciliationCycle;
  readonly callbackTrigger?: ProviderCallbackReconciliationTrigger;
  readonly duplicateOfWorkReference?: string;
  readonly decisionReason?: string;
  readonly outcomeSummary?: ProviderReconciliationOutcomeSummary;
}): ProviderReconciliationAuditEnvelope {
  const occurredAt = requireIso8601Timestamp(input.occurredAt, "occurredAt");
  const workReference =
    input.workReference === undefined
      ? undefined
      : requireNonEmptyText(input.workReference, "workReference");
  const duplicateOfWorkReference =
    input.duplicateOfWorkReference === undefined
      ? undefined
      : requireNonEmptyText(
          input.duplicateOfWorkReference,
          "duplicateOfWorkReference"
        );
  const decisionReason =
    input.decisionReason === undefined
      ? undefined
      : requireNonEmptyText(input.decisionReason, "decisionReason");

  return {
    auditVersion: "nivedge-reconciliation-audit-v1",
    auditReference: createAuditReference({
      eventType: input.eventType,
      occurredAt,
      identityReference: input.identityReference,
      requestReference: input.requestReference,
      ...(workReference === undefined ? {} : { workReference }),
      discriminator:
        duplicateOfWorkReference ??
        decisionReason ??
        input.outcomeSummary?.resolution
    }),
    eventType: input.eventType,
    occurredAt,
    executionIntentId: requireNonEmptyText(
      input.reconciliation.executionIntentId,
      "reconciliation.executionIntentId"
    ),
    submissionAttemptId: requireNonEmptyText(
      input.reconciliation.submissionAttemptId,
      "reconciliation.submissionAttemptId"
    ),
    brokerConnectionId: requireNonEmptyText(
      input.reconciliation.brokerConnectionId,
      "reconciliation.brokerConnectionId"
    ),
    providerCode: requireNonEmptyText(
      input.reconciliation.providerCode,
      "reconciliation.providerCode"
    ),
    providerCorrelationReference: requireNonEmptyText(
      input.reconciliation.providerCorrelationReference,
      "reconciliation.providerCorrelationReference"
    ),
    requestReference: requireNonEmptyText(
      input.requestReference,
      "requestReference"
    ),
    requestReason: requireSupportedRequestReason(input.requestReason),
    policyReference: requireNonEmptyText(
      input.policyReference,
      "policyReference"
    ),
    identityReference: requireNonEmptyText(
      input.identityReference,
      "identityReference"
    ),
    deduplicationKey: requireNonEmptyText(
      input.deduplicationKey,
      "deduplicationKey"
    ),
    ...(workReference === undefined ? {} : { workReference }),
    ...(input.cycle === undefined
      ? {}
      : {
          cycleReference: requireNonEmptyText(
            input.cycle.cycleReference,
            "cycle.cycleReference"
          )
        }),
    ...(input.callbackTrigger === undefined
      ? {}
      : {
          callbackTriggerReference: requireNonEmptyText(
            input.callbackTrigger.triggerReference,
            "callbackTrigger.triggerReference"
          ),
          callbackPayloadFingerprint: requireNonEmptyText(
            input.callbackTrigger.payloadFingerprint,
            "callbackTrigger.payloadFingerprint"
          )
        }),
    ...(duplicateOfWorkReference === undefined
      ? {}
      : { duplicateOfWorkReference }),
    ...(decisionReason === undefined ? {} : { decisionReason }),
    ...(input.outcomeSummary === undefined
      ? {}
      : {
          outcomeResolution: input.outcomeSummary.resolution,
          ...(input.outcomeSummary.normalizedStatus === undefined
            ? {}
            : {
                normalizedStatus: input.outcomeSummary.normalizedStatus
              })
        }),
    authoritativeExecutionEvidence: false,
    automaticResubmissionAllowed: false
  };
}

export function validateProviderReconciliationWorkItem(
  workItem: ProviderReconciliationWorkItem
): ProviderReconciliationWorkItem {
  const status = requireSupportedWorkStatus(workItem.status);
  const requestedAt = requireIso8601Timestamp(
    workItem.requestedAt,
    "workItem.requestedAt"
  );
  const scheduledAt = requireIso8601Timestamp(
    workItem.scheduledAt,
    "workItem.scheduledAt"
  );

  if (
    iso8601TimestampMs(scheduledAt, "workItem.scheduledAt") <
    iso8601TimestampMs(requestedAt, "workItem.requestedAt")
  ) {
    throw new TypeError(
      "workItem.scheduledAt cannot be earlier than workItem.requestedAt."
    );
  }

  const expectedIdentityReference = createIdentityReference(
    workItem.cycle.reconciliation
  );
  if (workItem.identityReference !== expectedIdentityReference) {
    throw new TypeError(
      "workItem.identityReference does not match its reconciliation cycle."
    );
  }

  const requestReason = requireSupportedRequestReason(workItem.requestReason);
  const callbackTrigger = workItem.cycle.callbackTrigger;
  const expectedDeduplicationKey = createDeduplicationKey({
    identityReference: expectedIdentityReference,
    requestReason,
    ...(callbackTrigger === undefined ? {} : { callbackTrigger })
  });

  if (workItem.deduplicationKey !== expectedDeduplicationKey) {
    throw new TypeError(
      "workItem.deduplicationKey does not match its reconciliation identity/source."
    );
  }

  if (requestReason === "provider_callback") {
    if (
      workItem.cycle.source !== "provider_callback" ||
      callbackTrigger === undefined ||
      workItem.requestReference !== callbackTrigger.triggerReference
    ) {
      throw new TypeError(
        "Provider-callback work item does not retain its exact callback trigger binding."
      );
    }
  } else if (
    workItem.cycle.source !== "server_requested" ||
    callbackTrigger !== undefined
  ) {
    throw new TypeError(
      "Non-callback work item must use a server-requested reconciliation cycle."
    );
  }

  if (status === "scheduled") {
    if (
      workItem.startedAt !== undefined ||
      workItem.completedAt !== undefined ||
      workItem.outcomeSummary !== undefined
    ) {
      throw new TypeError(
        "Scheduled work item must not contain started/completed outcome evidence."
      );
    }
  }

  if (status === "running") {
    if (
      workItem.startedAt === undefined ||
      workItem.completedAt !== undefined ||
      workItem.outcomeSummary !== undefined
    ) {
      throw new TypeError(
        "Running work item must retain startedAt and no completion evidence."
      );
    }

    const startedAt = requireIso8601Timestamp(
      workItem.startedAt,
      "workItem.startedAt"
    );
    if (
      iso8601TimestampMs(startedAt, "workItem.startedAt") <
      iso8601TimestampMs(scheduledAt, "workItem.scheduledAt")
    ) {
      throw new TypeError(
        "workItem.startedAt cannot be earlier than workItem.scheduledAt."
      );
    }
  }

  if (status === "completed") {
    if (
      workItem.startedAt === undefined ||
      workItem.completedAt === undefined ||
      workItem.outcomeSummary === undefined
    ) {
      throw new TypeError(
        "Completed work item must retain start/completion/outcome evidence."
      );
    }

    const startedAt = requireIso8601Timestamp(
      workItem.startedAt,
      "workItem.startedAt"
    );
    const completedAt = requireIso8601Timestamp(
      workItem.completedAt,
      "workItem.completedAt"
    );

    if (
      iso8601TimestampMs(startedAt, "workItem.startedAt") <
      iso8601TimestampMs(scheduledAt, "workItem.scheduledAt") ||
      iso8601TimestampMs(completedAt, "workItem.completedAt") <
      iso8601TimestampMs(startedAt, "workItem.startedAt")
    ) {
      throw new TypeError(
        "Completed work item timestamps must be monotonic."
      );
    }
  }

  requireNonEmptyText(workItem.workReference, "workItem.workReference");
  requireNonEmptyText(workItem.requestReference, "workItem.requestReference");
  requireNonEmptyText(workItem.policyReference, "workItem.policyReference");

  return workItem;
}

function outcomeSummary(
  application: ProviderReconciliationCycleApplication
): ProviderReconciliationOutcomeSummary {
  if (application.outcome.resolution !== "matched") {
    return {
      resolution: application.outcome.resolution
    };
  }

  return {
    resolution: "matched",
    normalizedStatus: application.outcome.normalizedStatus
  };
}

function newestCompletedWorkForIdentity(
  existingWorkItems: readonly ProviderReconciliationWorkItem[],
  identityReference: string
): ProviderReconciliationWorkItem | undefined {
  return existingWorkItems
    .filter(
      (item) =>
        item.identityReference === identityReference &&
        item.status === "completed"
    )
    .sort(
      (left, right) =>
        iso8601TimestampMs(
          right.completedAt ?? "",
          "right.completedAt"
        ) -
        iso8601TimestampMs(
          left.completedAt ?? "",
          "left.completedAt"
        )
    )[0];
}

/**
 * Produces a pure reconciliation-work scheduling decision.
 *
 * Dedup rules:
 * - the same callback payload fingerprint for the same durable submission is
 *   an exact duplicate even after earlier work completed;
 * - any already scheduled/running reconciliation for the same durable
 *   submission coalesces all new requests;
 * - non-callback server/manual/periodic requests may also coalesce behind a
 *   recent completed reconciliation according to an explicit caller policy;
 * - a new callback fingerprint bypasses the recent-completion window because
 *   it may represent new provider-side activity, but still cannot become
 *   execution truth without authoritative reconciliation.
 */
export function scheduleProviderReconciliationWork(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly credentialBinding: ProviderCredentialBinding;
  readonly request: ProviderReconciliationScheduleRequest;
  readonly policy: ProviderReconciliationSchedulingPolicy;
  readonly existingWorkItems: readonly ProviderReconciliationWorkItem[];
}): ProviderReconciliationScheduleDecision {
  const durableReconciliation =
    createExecutionSubmissionReconciliationContext(
      input.intent,
      input.attempt
    );
  const identityReference = createIdentityReference(durableReconciliation);
  const request = normalizeRequest({
    request: input.request,
    durableReconciliation
  });

  const durableSchedulingLowerBound =
    input.attempt.lastReconciledAt ??
    input.attempt.outcomeObservedAt ??
    input.attempt.dispatchedAt;

  if (
    durableSchedulingLowerBound !== undefined &&
    iso8601TimestampMs(request.requestedAt, "request.requestedAt") <
      iso8601TimestampMs(
        durableSchedulingLowerBound,
        "durableSchedulingLowerBound"
      )
  ) {
    throw new TypeError(
      "request.requestedAt cannot be earlier than current durable reconciliation timing evidence."
    );
  }

  const policyReference = requireNonEmptyText(
    input.policy.policyReference,
    "policy.policyReference"
  );
  const minimumServerRepeatIntervalSeconds =
    requireNonNegativeSafeInteger(
      input.policy.minimumServerRepeatIntervalSeconds,
      "policy.minimumServerRepeatIntervalSeconds"
    );

  const preparation = prepareProviderReconciliationCycle({
    intent: input.intent,
    attempt: input.attempt,
    credentialBinding: input.credentialBinding,
    ...(request.callbackTrigger === undefined
      ? {}
      : { callbackTrigger: request.callbackTrigger })
  });

  const deduplicationKey = createDeduplicationKey({
    identityReference,
    requestReason: request.requestReason,
    ...(request.callbackTrigger === undefined
      ? {}
      : { callbackTrigger: request.callbackTrigger })
  });

  if (preparation.disposition === "defer") {
    return {
      disposition: "deferred",
      reason: preparation.reason,
      audit: createAuditEnvelope({
        eventType: "reconciliation_work_deferred",
        occurredAt: request.requestedAt,
        reconciliation: durableReconciliation,
        requestReference: request.requestReference,
        requestReason: request.requestReason,
        policyReference,
        identityReference,
        deduplicationKey,
        callbackTrigger: request.callbackTrigger,
        decisionReason: preparation.reason
      })
    };
  }

  const existingWorkItems = input.existingWorkItems.map(validateProviderReconciliationWorkItem);

  if (request.requestReason !== "provider_callback") {
    const exactRequestDuplicate = existingWorkItems.find(
      (item) =>
        item.identityReference === identityReference &&
        item.requestReference === request.requestReference
    );

    if (exactRequestDuplicate !== undefined) {
      return {
        disposition: "deduplicated",
        reason: "exact_request_duplicate",
        duplicateOfWorkReference: exactRequestDuplicate.workReference,
        audit: createAuditEnvelope({
          eventType: "reconciliation_work_deduplicated",
          occurredAt: request.requestedAt,
          reconciliation: durableReconciliation,
          requestReference: request.requestReference,
          requestReason: request.requestReason,
          policyReference,
          identityReference,
          deduplicationKey,
          cycle: preparation.cycle,
          duplicateOfWorkReference: exactRequestDuplicate.workReference,
          decisionReason: "exact_request_duplicate"
        })
      };
    }
  }

  if (request.requestReason === "provider_callback") {
    const exactCallbackDuplicate = existingWorkItems.find(
      (item) => item.deduplicationKey === deduplicationKey
    );

    if (exactCallbackDuplicate !== undefined) {
      return {
        disposition: "deduplicated",
        reason: "exact_callback_duplicate",
        duplicateOfWorkReference:
          exactCallbackDuplicate.workReference,
        audit: createAuditEnvelope({
          eventType: "reconciliation_work_deduplicated",
          occurredAt: request.requestedAt,
          reconciliation: durableReconciliation,
          requestReference: request.requestReference,
          requestReason: request.requestReason,
          policyReference,
          identityReference,
          deduplicationKey,
          cycle: preparation.cycle,
          callbackTrigger: request.callbackTrigger,
          duplicateOfWorkReference:
            exactCallbackDuplicate.workReference,
          decisionReason: "exact_callback_duplicate"
        })
      };
    }
  }

  const inFlight = existingWorkItems.find(
    (item) =>
      item.identityReference === identityReference &&
      (item.status === "scheduled" || item.status === "running")
  );

  if (inFlight !== undefined) {
    return {
      disposition: "deduplicated",
      reason: "reconciliation_in_flight",
      duplicateOfWorkReference: inFlight.workReference,
      audit: createAuditEnvelope({
        eventType: "reconciliation_work_deduplicated",
        occurredAt: request.requestedAt,
        reconciliation: durableReconciliation,
        requestReference: request.requestReference,
        requestReason: request.requestReason,
        policyReference,
        identityReference,
        deduplicationKey,
        cycle: preparation.cycle,
        callbackTrigger: request.callbackTrigger,
        duplicateOfWorkReference: inFlight.workReference,
        decisionReason: "reconciliation_in_flight"
      })
    };
  }

  if (request.requestReason !== "provider_callback") {
    const newestCompleted = newestCompletedWorkForIdentity(
      existingWorkItems,
      identityReference
    );

    if (newestCompleted?.completedAt !== undefined) {
      const elapsedSeconds =
        (iso8601TimestampMs(
          request.requestedAt,
          "request.requestedAt"
        ) -
          iso8601TimestampMs(
            newestCompleted.completedAt,
            "newestCompleted.completedAt"
          )) /
        1000;

      if (elapsedSeconds < 0) {
        throw new TypeError(
          "request.requestedAt cannot be earlier than existing reconciliation completion evidence."
        );
      }

      if (elapsedSeconds < minimumServerRepeatIntervalSeconds) {
        return {
          disposition: "deduplicated",
          reason: "recent_reconciliation_completed",
          duplicateOfWorkReference:
            newestCompleted.workReference,
          audit: createAuditEnvelope({
            eventType: "reconciliation_work_deduplicated",
            occurredAt: request.requestedAt,
            reconciliation: durableReconciliation,
            requestReference: request.requestReference,
            requestReason: request.requestReason,
            policyReference,
            identityReference,
            deduplicationKey,
            cycle: preparation.cycle,
            duplicateOfWorkReference:
              newestCompleted.workReference,
            decisionReason: "recent_reconciliation_completed"
          })
        };
      }
    }
  }

  const workReference = createWorkReference({
    identityReference,
    requestReference: request.requestReference
  });

  const workItem: ProviderReconciliationWorkItem = {
    workReference,
    identityReference,
    deduplicationKey,
    requestReference: request.requestReference,
    requestReason: request.requestReason,
    requestedAt: request.requestedAt,
    scheduledAt: request.requestedAt,
    status: "scheduled",
    policyReference,
    cycle: preparation.cycle
  };

  return {
    disposition: "scheduled",
    workItem,
    audit: createAuditEnvelope({
      eventType: "reconciliation_work_scheduled",
      occurredAt: request.requestedAt,
      reconciliation: durableReconciliation,
      requestReference: request.requestReference,
      requestReason: request.requestReason,
      policyReference,
      identityReference,
      deduplicationKey,
      workReference,
      cycle: preparation.cycle,
      callbackTrigger: request.callbackTrigger
    })
  };
}

export function markProviderReconciliationWorkStarted(input: {
  readonly workItem: ProviderReconciliationWorkItem;
  readonly startedAt: string;
}): StartedProviderReconciliationWork {
  const workItem = validateProviderReconciliationWorkItem(input.workItem);
  if (workItem.status !== "scheduled") {
    throw new TypeError(
      `markProviderReconciliationWorkStarted is not allowed while work status=${workItem.status}.`
    );
  }

  const startedAt = requireIso8601Timestamp(
    input.startedAt,
    "startedAt"
  );
  if (
    iso8601TimestampMs(startedAt, "startedAt") <
    iso8601TimestampMs(workItem.scheduledAt, "workItem.scheduledAt")
  ) {
    throw new TypeError(
      "startedAt cannot be earlier than workItem.scheduledAt."
    );
  }

  const startedWorkItem: ProviderReconciliationWorkItem = {
    ...workItem,
    status: "running",
    startedAt
  };

  return {
    workItem: startedWorkItem,
    audit: createAuditEnvelope({
      eventType: "reconciliation_work_started",
      occurredAt: startedAt,
      reconciliation: workItem.cycle.reconciliation,
      requestReference: workItem.requestReference,
      requestReason: workItem.requestReason,
      policyReference: workItem.policyReference,
      identityReference: workItem.identityReference,
      deduplicationKey: workItem.deduplicationKey,
      workReference: workItem.workReference,
      cycle: workItem.cycle,
      callbackTrigger: workItem.cycle.callbackTrigger
    })
  };
}

/**
 * Completes one already-started reconciliation work item from a supplied
 * provider observation. This function performs no network I/O. The existing
 * reconciliation-cycle layer re-derives the cycle from current durable state
 * before any normalized observation can affect returned domain state.
 */
export function completeProviderReconciliationWork(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly credentialBinding: ProviderCredentialBinding;
  readonly workItem: ProviderReconciliationWorkItem;
  readonly observation: ProviderReconciliationObservation;
}): CompletedProviderReconciliationWork {
  const workItem = validateProviderReconciliationWorkItem(input.workItem);
  if (workItem.status !== "running" || workItem.startedAt === undefined) {
    throw new TypeError(
      `completeProviderReconciliationWork is not allowed while work status=${workItem.status}.`
    );
  }

  const application = applyProviderReconciliationCycleObservation({
    intent: input.intent,
    attempt: input.attempt,
    credentialBinding: input.credentialBinding,
    cycle: workItem.cycle,
    observation: input.observation
  });
  const completedAt = requireIso8601Timestamp(
    input.observation.checkedAt,
    "observation.checkedAt"
  );

  if (
    iso8601TimestampMs(completedAt, "observation.checkedAt") <
    iso8601TimestampMs(workItem.startedAt, "workItem.startedAt")
  ) {
    throw new TypeError(
      "observation.checkedAt cannot be earlier than workItem.startedAt."
    );
  }

  const summary = outcomeSummary(application);
  const completedWorkItem: ProviderReconciliationWorkItem = {
    ...workItem,
    status: "completed",
    completedAt,
    outcomeSummary: summary
  };

  return {
    workItem: completedWorkItem,
    application,
    audit: createAuditEnvelope({
      eventType: "reconciliation_work_completed",
      occurredAt: completedAt,
      reconciliation: application.cycle.reconciliation,
      requestReference: workItem.requestReference,
      requestReason: workItem.requestReason,
      policyReference: workItem.policyReference,
      identityReference: workItem.identityReference,
      deduplicationKey: workItem.deduplicationKey,
      workReference: workItem.workReference,
      cycle: application.cycle,
      callbackTrigger: application.cycle.callbackTrigger,
      outcomeSummary: summary
    })
  };
}
