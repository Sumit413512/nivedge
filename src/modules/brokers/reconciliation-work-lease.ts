/// <reference types="node" />
import { createHash } from "node:crypto";
import type { ExecutionIntent } from "../../domain/execution";
import type { ExecutionSubmissionAttempt } from "../../domain/execution-submission";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import type { ProviderReconciliationObservation } from "./reconciliation-normalizer";
import {
  completeProviderReconciliationWork,
  markProviderReconciliationWorkStarted,
  validateProviderReconciliationWorkItem,
  type CompletedProviderReconciliationWork,
  type ProviderReconciliationAuditEnvelope,
  type ProviderReconciliationWorkItem
} from "./reconciliation-work-scheduler";
import type { ProviderCredentialBinding } from "./submission-transport-plan";

export interface ProviderReconciliationLeasePolicy {
  readonly policyReference: string;
  readonly leaseDurationSeconds: number;
}

export interface ProviderReconciliationWorkLease {
  readonly leaseReference: string;
  readonly workReference: string;
  readonly claimantReference: string;
  /**
   * Monotonic fencing generation. Persistence must compare this value
   * atomically so a worker holding generation N cannot commit after N+1 exists.
   */
  readonly generation: number;
  readonly claimedAt: string;
  readonly expiresAt: string;
  readonly policyReference: string;
}

export interface ProviderReconciliationLeaseState {
  readonly workReference: string;
  readonly latestGeneration: number;
  readonly activeLease?: ProviderReconciliationWorkLease;
  readonly lastReleasedAt?: string;
}

export type ProviderReconciliationLeaseAuditEventType =
  | "reconciliation_lease_claimed"
  | "reconciliation_lease_reclaimed"
  | "reconciliation_lease_busy"
  | "reconciliation_lease_not_claimable"
  | "reconciliation_lease_renewed"
  | "reconciliation_lease_renewal_rejected"
  | "reconciliation_lease_released"
  | "reconciliation_lease_release_rejected"
  | "reconciliation_lease_completion_rejected"
  | "reconciliation_lease_completed";

export interface ProviderReconciliationLeaseAuditEnvelope {
  readonly auditVersion: "nivedge-reconciliation-lease-audit-v1";
  readonly auditReference: string;
  readonly eventType: ProviderReconciliationLeaseAuditEventType;
  readonly occurredAt: string;
  readonly workReference: string;
  readonly identityReference: string;
  readonly requestReference: string;
  readonly requestReason: ProviderReconciliationWorkItem["requestReason"];
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly brokerConnectionId: string;
  readonly providerCode: string;
  readonly leasePolicyReference: string;
  readonly claimantReference: string;
  readonly leaseReference?: string;
  readonly generation?: number;
  readonly leaseExpiresAt?: string;
  readonly previousLeaseReference?: string;
  readonly previousGeneration?: number;
  readonly decisionReason?: string;
  readonly authoritativeExecutionEvidence: false;
  readonly automaticResubmissionAllowed: false;
}

export type ProviderReconciliationLeaseClaimDecision =
  | {
      readonly disposition: "claimed";
      readonly mode: "initial_claim" | "expired_reclaim" | "released_reclaim";
      readonly workItem: ProviderReconciliationWorkItem;
      readonly leaseState: ProviderReconciliationLeaseState;
      readonly lease: ProviderReconciliationWorkLease;
      readonly workStartedAudit?: ProviderReconciliationAuditEnvelope;
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    }
  | {
      readonly disposition: "busy";
      readonly reason: "active_lease";
      readonly leaseState: ProviderReconciliationLeaseState;
      readonly activeLease: ProviderReconciliationWorkLease;
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    }
  | {
      readonly disposition: "not_claimable";
      readonly reason: "work_completed";
      readonly leaseState: ProviderReconciliationLeaseState;
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    };

export type ProviderReconciliationLeaseRenewalDecision =
  | {
      readonly disposition: "renewed";
      readonly leaseState: ProviderReconciliationLeaseState;
      readonly lease: ProviderReconciliationWorkLease;
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    }
  | {
      readonly disposition: "rejected";
      readonly reason:
        | "stale_lease"
        | "lease_expired"
        | "renewal_would_not_extend";
      readonly leaseState: ProviderReconciliationLeaseState;
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    };

export type ProviderReconciliationLeaseReleaseDecision =
  | {
      readonly disposition: "released";
      readonly leaseState: ProviderReconciliationLeaseState;
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    }
  | {
      readonly disposition: "rejected";
      readonly reason: "stale_lease" | "lease_expired";
      readonly leaseState: ProviderReconciliationLeaseState;
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    };

export type ProviderReconciliationClaimedCompletionDecision =
  | {
      readonly disposition: "completed";
      readonly leaseState: ProviderReconciliationLeaseState;
      readonly completion: CompletedProviderReconciliationWork;
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    }
  | {
      readonly disposition: "rejected";
      readonly reason: "stale_lease" | "lease_expired";
      readonly leaseState: ProviderReconciliationLeaseState;
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    };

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

function requirePositiveSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer.`);
  }

  return value;
}

function addSeconds(timestamp: string, seconds: number, name: string): string {
  const baseMs = iso8601TimestampMs(timestamp, name);
  const durationMs = seconds * 1000;
  const resultMs = baseMs + durationMs;

  if (!Number.isSafeInteger(durationMs) || !Number.isFinite(resultMs)) {
    throw new TypeError("Lease duration produces an invalid timestamp.");
  }

  const result = new Date(resultMs);
  if (!Number.isFinite(result.getTime())) {
    throw new TypeError("Lease duration produces an invalid timestamp.");
  }

  return result.toISOString();
}

function createLeaseReference(input: {
  readonly workReference: string;
  readonly claimantReference: string;
  readonly generation: number;
  readonly claimedAt: string;
  readonly expiresAt: string;
  readonly policyReference: string;
}): string {
  return `nivedge-reconciliation-lease-v1:${hashParts(
    "nivedge-reconciliation-lease-v1",
    [
      input.workReference,
      input.claimantReference,
      String(input.generation),
      input.claimedAt,
      input.expiresAt,
      input.policyReference
    ]
  )}`;
}

function validateLease(
  lease: ProviderReconciliationWorkLease
): ProviderReconciliationWorkLease {
  const workReference = requireNonEmptyText(
    lease.workReference,
    "lease.workReference"
  );
  const claimantReference = requireNonEmptyText(
    lease.claimantReference,
    "lease.claimantReference"
  );
  const generation = requirePositiveSafeInteger(
    lease.generation,
    "lease.generation"
  );
  const claimedAt = requireIso8601Timestamp(
    lease.claimedAt,
    "lease.claimedAt"
  );
  const expiresAt = requireIso8601Timestamp(
    lease.expiresAt,
    "lease.expiresAt"
  );
  const policyReference = requireNonEmptyText(
    lease.policyReference,
    "lease.policyReference"
  );

  if (
    iso8601TimestampMs(expiresAt, "lease.expiresAt") <=
    iso8601TimestampMs(claimedAt, "lease.claimedAt")
  ) {
    throw new TypeError(
      "lease.expiresAt must be later than lease.claimedAt."
    );
  }

  const expectedReference = createLeaseReference({
    workReference,
    claimantReference,
    generation,
    claimedAt,
    expiresAt,
    policyReference
  });

  if (lease.leaseReference !== expectedReference) {
    throw new TypeError(
      "lease.leaseReference does not match the lease evidence."
    );
  }

  return lease;
}

function validateLeaseState(
  workItem: ProviderReconciliationWorkItem,
  leaseState: ProviderReconciliationLeaseState | undefined
): ProviderReconciliationLeaseState {
  const validatedWorkItem =
    validateProviderReconciliationWorkItem(workItem);

  if (leaseState === undefined) {
    return {
      workReference: validatedWorkItem.workReference,
      latestGeneration: 0
    };
  }

  if (leaseState.workReference !== validatedWorkItem.workReference) {
    throw new TypeError(
      "leaseState.workReference does not match workItem.workReference."
    );
  }

  const latestGeneration = requireNonNegativeSafeInteger(
    leaseState.latestGeneration,
    "leaseState.latestGeneration"
  );

  const lastReleasedAt =
    leaseState.lastReleasedAt === undefined
      ? undefined
      : requireIso8601Timestamp(
          leaseState.lastReleasedAt,
          "leaseState.lastReleasedAt"
        );

  if (leaseState.activeLease !== undefined) {
    const activeLease = validateLease(leaseState.activeLease);

    if (activeLease.workReference !== validatedWorkItem.workReference) {
      throw new TypeError(
        "leaseState.activeLease does not belong to the work item."
      );
    }

    if (activeLease.generation !== latestGeneration) {
      throw new TypeError(
        "leaseState.activeLease generation must equal leaseState.latestGeneration."
      );
    }

    if (validatedWorkItem.status !== "running") {
      throw new TypeError(
        "Only running reconciliation work may retain an active lease."
      );
    }

    if (
      lastReleasedAt !== undefined &&
      iso8601TimestampMs(
        lastReleasedAt,
        "leaseState.lastReleasedAt"
      ) >
        iso8601TimestampMs(
          activeLease.claimedAt,
          "leaseState.activeLease.claimedAt"
        )
    ) {
      throw new TypeError(
        "leaseState.lastReleasedAt cannot be later than the active lease claim."
      );
    }
  }

  if (
    validatedWorkItem.status === "completed" &&
    leaseState.activeLease !== undefined
  ) {
    throw new TypeError(
      "Completed reconciliation work cannot retain an active lease."
    );
  }

  return {
    workReference: validatedWorkItem.workReference,
    latestGeneration,
    ...(leaseState.activeLease === undefined
      ? {}
      : { activeLease: leaseState.activeLease }),
    ...(lastReleasedAt === undefined ? {} : { lastReleasedAt })
  };
}

function validatePolicy(
  policy: ProviderReconciliationLeasePolicy
): ProviderReconciliationLeasePolicy {
  return {
    policyReference: requireNonEmptyText(
      policy.policyReference,
      "policy.policyReference"
    ),
    leaseDurationSeconds: requirePositiveSafeInteger(
      policy.leaseDurationSeconds,
      "policy.leaseDurationSeconds"
    )
  };
}

function createAuditEnvelope(input: {
  readonly eventType: ProviderReconciliationLeaseAuditEventType;
  readonly occurredAt: string;
  readonly workItem: ProviderReconciliationWorkItem;
  readonly policyReference: string;
  readonly claimantReference: string;
  readonly lease?: ProviderReconciliationWorkLease;
  readonly previousLease?: ProviderReconciliationWorkLease;
  readonly decisionReason?: string;
}): ProviderReconciliationLeaseAuditEnvelope {
  const occurredAt = requireIso8601Timestamp(
    input.occurredAt,
    "occurredAt"
  );
  const workItem =
    validateProviderReconciliationWorkItem(input.workItem);
  const claimantReference = requireNonEmptyText(
    input.claimantReference,
    "claimantReference"
  );
  const policyReference = requireNonEmptyText(
    input.policyReference,
    "policyReference"
  );
  const decisionReason =
    input.decisionReason === undefined
      ? undefined
      : requireNonEmptyText(input.decisionReason, "decisionReason");
  const reconciliation = workItem.cycle.reconciliation;
  const lease =
    input.lease === undefined ? undefined : validateLease(input.lease);
  const previousLease =
    input.previousLease === undefined
      ? undefined
      : validateLease(input.previousLease);

  const auditReference = `nivedge-reconciliation-lease-audit-v1:${hashParts(
    "nivedge-reconciliation-lease-audit-v1",
    [
      input.eventType,
      occurredAt,
      workItem.workReference,
      claimantReference,
      lease?.leaseReference ?? "",
      previousLease?.leaseReference ?? "",
      decisionReason ?? ""
    ]
  )}`;

  return {
    auditVersion: "nivedge-reconciliation-lease-audit-v1",
    auditReference,
    eventType: input.eventType,
    occurredAt,
    workReference: workItem.workReference,
    identityReference: workItem.identityReference,
    requestReference: workItem.requestReference,
    requestReason: workItem.requestReason,
    executionIntentId: requireNonEmptyText(
      reconciliation.executionIntentId,
      "reconciliation.executionIntentId"
    ),
    submissionAttemptId: requireNonEmptyText(
      reconciliation.submissionAttemptId,
      "reconciliation.submissionAttemptId"
    ),
    brokerConnectionId: requireNonEmptyText(
      reconciliation.brokerConnectionId,
      "reconciliation.brokerConnectionId"
    ),
    providerCode: requireNonEmptyText(
      reconciliation.providerCode,
      "reconciliation.providerCode"
    ),
    leasePolicyReference: policyReference,
    claimantReference,
    ...(lease === undefined
      ? {}
      : {
          leaseReference: lease.leaseReference,
          generation: lease.generation,
          leaseExpiresAt: lease.expiresAt
        }),
    ...(previousLease === undefined
      ? {}
      : {
          previousLeaseReference: previousLease.leaseReference,
          previousGeneration: previousLease.generation
        }),
    ...(decisionReason === undefined ? {} : { decisionReason }),
    authoritativeExecutionEvidence: false,
    automaticResubmissionAllowed: false
  };
}

function requireLeasePolicyBinding(
  lease: ProviderReconciliationWorkLease,
  policy: ProviderReconciliationLeasePolicy
): void {
  if (lease.policyReference !== policy.policyReference) {
    throw new TypeError(
      "Lease policy does not match the policy that created the active lease."
    );
  }
}

function leaseMatchesActive(
  leaseState: ProviderReconciliationLeaseState,
  lease: ProviderReconciliationWorkLease
): boolean {
  return (
    leaseState.activeLease !== undefined &&
    leaseState.activeLease.leaseReference === lease.leaseReference &&
    leaseState.activeLease.generation === lease.generation &&
    leaseState.activeLease.claimantReference === lease.claimantReference
  );
}

function isExpiredAt(
  lease: ProviderReconciliationWorkLease,
  timestamp: string
): boolean {
  return (
    iso8601TimestampMs(timestamp, "timestamp") >=
    iso8601TimestampMs(lease.expiresAt, "lease.expiresAt")
  );
}

function requireClaimChronology(
  workItem: ProviderReconciliationWorkItem,
  claimedAt: string
): void {
  const claimedAtMs = iso8601TimestampMs(claimedAt, "claimedAt");
  const scheduledAtMs = iso8601TimestampMs(
    workItem.scheduledAt,
    "workItem.scheduledAt"
  );

  if (claimedAtMs < scheduledAtMs) {
    throw new TypeError(
      "claimedAt cannot be earlier than workItem.scheduledAt."
    );
  }

  if (
    workItem.startedAt !== undefined &&
    claimedAtMs <
      iso8601TimestampMs(workItem.startedAt, "workItem.startedAt")
  ) {
    throw new TypeError(
      "claimedAt cannot be earlier than workItem.startedAt."
    );
  }
}

function buildLease(input: {
  readonly workItem: ProviderReconciliationWorkItem;
  readonly claimantReference: string;
  readonly generation: number;
  readonly claimedAt: string;
  readonly policy: ProviderReconciliationLeasePolicy;
}): ProviderReconciliationWorkLease {
  const claimedAt = requireIso8601Timestamp(
    input.claimedAt,
    "claimedAt"
  );
  const claimantReference = requireNonEmptyText(
    input.claimantReference,
    "claimantReference"
  );
  const generation = requirePositiveSafeInteger(
    input.generation,
    "generation"
  );
  const expiresAt = addSeconds(
    claimedAt,
    input.policy.leaseDurationSeconds,
    "claimedAt"
  );

  const leaseReference = createLeaseReference({
    workReference: input.workItem.workReference,
    claimantReference,
    generation,
    claimedAt,
    expiresAt,
    policyReference: input.policy.policyReference
  });

  return {
    leaseReference,
    workReference: input.workItem.workReference,
    claimantReference,
    generation,
    claimedAt,
    expiresAt,
    policyReference: input.policy.policyReference
  };
}

/**
 * Claims one reconciliation work item using a monotonic fencing generation.
 *
 * Lease validity is half-open: [claimedAt, expiresAt). At the exact expiresAt
 * instant the lease is expired and another worker may reclaim the work.
 *
 * This function performs no persistence. A future persistence layer must
 * atomically compare-and-set latestGeneration/activeLease for workReference.
 */
export function claimProviderReconciliationWork(input: {
  readonly workItem: ProviderReconciliationWorkItem;
  readonly leaseState?: ProviderReconciliationLeaseState;
  readonly claimantReference: string;
  readonly claimedAt: string;
  readonly policy: ProviderReconciliationLeasePolicy;
}): ProviderReconciliationLeaseClaimDecision {
  const workItem =
    validateProviderReconciliationWorkItem(input.workItem);
  const policy = validatePolicy(input.policy);
  const claimantReference = requireNonEmptyText(
    input.claimantReference,
    "claimantReference"
  );
  const claimedAt = requireIso8601Timestamp(
    input.claimedAt,
    "claimedAt"
  );
  const leaseState = validateLeaseState(workItem, input.leaseState);

  requireClaimChronology(workItem, claimedAt);

  if (
    leaseState.lastReleasedAt !== undefined &&
    iso8601TimestampMs(claimedAt, "claimedAt") <
      iso8601TimestampMs(
        leaseState.lastReleasedAt,
        "leaseState.lastReleasedAt"
      )
  ) {
    throw new TypeError(
      "claimedAt cannot be earlier than leaseState.lastReleasedAt."
    );
  }

  if (workItem.status === "completed") {
    return {
      disposition: "not_claimable",
      reason: "work_completed",
      leaseState,
      audit: createAuditEnvelope({
        eventType: "reconciliation_lease_not_claimable",
        occurredAt: claimedAt,
        workItem,
        policyReference: policy.policyReference,
        claimantReference,
        decisionReason: "work_completed"
      })
    };
  }

  const previousLease = leaseState.activeLease;

  if (
    previousLease !== undefined &&
    !isExpiredAt(previousLease, claimedAt)
  ) {
    return {
      disposition: "busy",
      reason: "active_lease",
      leaseState,
      activeLease: previousLease,
      audit: createAuditEnvelope({
        eventType: "reconciliation_lease_busy",
        occurredAt: claimedAt,
        workItem,
        policyReference: policy.policyReference,
        claimantReference,
        lease: previousLease,
        decisionReason: "active_lease"
      })
    };
  }

  const generation = leaseState.latestGeneration + 1;
  requirePositiveSafeInteger(generation, "nextGeneration");

  const startResult =
    workItem.status === "scheduled"
      ? markProviderReconciliationWorkStarted({
          workItem,
          startedAt: claimedAt
        })
      : undefined;
  const runningWorkItem = startResult?.workItem ?? workItem;

  const lease = buildLease({
    workItem: runningWorkItem,
    claimantReference,
    generation,
    claimedAt,
    policy
  });

  const nextLeaseState: ProviderReconciliationLeaseState = {
    workReference: runningWorkItem.workReference,
    latestGeneration: generation,
    activeLease: lease,
    ...(leaseState.lastReleasedAt === undefined
      ? {}
      : { lastReleasedAt: leaseState.lastReleasedAt })
  };

  const mode =
    previousLease !== undefined
      ? "expired_reclaim"
      : leaseState.latestGeneration === 0
        ? "initial_claim"
        : "released_reclaim";

  return {
    disposition: "claimed",
    mode,
    workItem: runningWorkItem,
    leaseState: nextLeaseState,
    lease,
    ...(startResult === undefined
      ? {}
      : { workStartedAudit: startResult.audit }),
    audit: createAuditEnvelope({
      eventType:
        mode === "initial_claim"
          ? "reconciliation_lease_claimed"
          : "reconciliation_lease_reclaimed",
      occurredAt: claimedAt,
      workItem: runningWorkItem,
      policyReference: policy.policyReference,
      claimantReference,
      lease,
      ...(previousLease === undefined ? {} : { previousLease }),
      ...(mode === "expired_reclaim"
        ? { decisionReason: "previous_lease_expired" }
        : mode === "released_reclaim"
          ? { decisionReason: "previous_lease_released" }
          : {})
    })
  };
}

export function renewProviderReconciliationWorkLease(input: {
  readonly workItem: ProviderReconciliationWorkItem;
  readonly leaseState: ProviderReconciliationLeaseState;
  readonly lease: ProviderReconciliationWorkLease;
  readonly renewedAt: string;
  readonly policy: ProviderReconciliationLeasePolicy;
}): ProviderReconciliationLeaseRenewalDecision {
  const workItem =
    validateProviderReconciliationWorkItem(input.workItem);
  const policy = validatePolicy(input.policy);
  const leaseState = validateLeaseState(workItem, input.leaseState);
  const suppliedLease = validateLease(input.lease);
  requireLeasePolicyBinding(suppliedLease, policy);
  const renewedAt = requireIso8601Timestamp(
    input.renewedAt,
    "renewedAt"
  );

  if (!leaseMatchesActive(leaseState, suppliedLease)) {
    return {
      disposition: "rejected",
      reason: "stale_lease",
      leaseState,
      audit: createAuditEnvelope({
        eventType: "reconciliation_lease_renewal_rejected",
        occurredAt: renewedAt,
        workItem,
        policyReference: policy.policyReference,
        claimantReference: suppliedLease.claimantReference,
        lease: suppliedLease,
        decisionReason: "stale_lease"
      })
    };
  }

  if (isExpiredAt(suppliedLease, renewedAt)) {
    return {
      disposition: "rejected",
      reason: "lease_expired",
      leaseState,
      audit: createAuditEnvelope({
        eventType: "reconciliation_lease_renewal_rejected",
        occurredAt: renewedAt,
        workItem,
        policyReference: policy.policyReference,
        claimantReference: suppliedLease.claimantReference,
        lease: suppliedLease,
        decisionReason: "lease_expired"
      })
    };
  }

  if (
    iso8601TimestampMs(renewedAt, "renewedAt") <
    iso8601TimestampMs(suppliedLease.claimedAt, "lease.claimedAt")
  ) {
    throw new TypeError(
      "renewedAt cannot be earlier than lease.claimedAt."
    );
  }

  const candidateExpiresAt = addSeconds(
    renewedAt,
    policy.leaseDurationSeconds,
    "renewedAt"
  );

  if (
    iso8601TimestampMs(candidateExpiresAt, "candidateExpiresAt") <=
    iso8601TimestampMs(suppliedLease.expiresAt, "lease.expiresAt")
  ) {
    return {
      disposition: "rejected",
      reason: "renewal_would_not_extend",
      leaseState,
      audit: createAuditEnvelope({
        eventType: "reconciliation_lease_renewal_rejected",
        occurredAt: renewedAt,
        workItem,
        policyReference: policy.policyReference,
        claimantReference: suppliedLease.claimantReference,
        lease: suppliedLease,
        decisionReason: "renewal_would_not_extend"
      })
    };
  }

  const renewedLease: ProviderReconciliationWorkLease = {
    leaseReference: createLeaseReference({
      workReference: suppliedLease.workReference,
      claimantReference: suppliedLease.claimantReference,
      generation: suppliedLease.generation,
      claimedAt: suppliedLease.claimedAt,
      expiresAt: candidateExpiresAt,
      policyReference: policy.policyReference
    }),
    workReference: suppliedLease.workReference,
    claimantReference: suppliedLease.claimantReference,
    generation: suppliedLease.generation,
    claimedAt: suppliedLease.claimedAt,
    expiresAt: candidateExpiresAt,
    policyReference: policy.policyReference
  };

  const nextLeaseState: ProviderReconciliationLeaseState = {
    workReference: leaseState.workReference,
    latestGeneration: leaseState.latestGeneration,
    activeLease: renewedLease,
    ...(leaseState.lastReleasedAt === undefined
      ? {}
      : { lastReleasedAt: leaseState.lastReleasedAt })
  };

  return {
    disposition: "renewed",
    leaseState: nextLeaseState,
    lease: renewedLease,
    audit: createAuditEnvelope({
      eventType: "reconciliation_lease_renewed",
      occurredAt: renewedAt,
      workItem,
      policyReference: policy.policyReference,
      claimantReference: suppliedLease.claimantReference,
      lease: renewedLease,
      previousLease: suppliedLease
    })
  };
}

export function releaseProviderReconciliationWorkLease(input: {
  readonly workItem: ProviderReconciliationWorkItem;
  readonly leaseState: ProviderReconciliationLeaseState;
  readonly lease: ProviderReconciliationWorkLease;
  readonly releasedAt: string;
  readonly policy: ProviderReconciliationLeasePolicy;
}): ProviderReconciliationLeaseReleaseDecision {
  const workItem =
    validateProviderReconciliationWorkItem(input.workItem);
  const policy = validatePolicy(input.policy);
  const leaseState = validateLeaseState(workItem, input.leaseState);
  const suppliedLease = validateLease(input.lease);
  requireLeasePolicyBinding(suppliedLease, policy);
  const releasedAt = requireIso8601Timestamp(
    input.releasedAt,
    "releasedAt"
  );

  if (!leaseMatchesActive(leaseState, suppliedLease)) {
    return {
      disposition: "rejected",
      reason: "stale_lease",
      leaseState,
      audit: createAuditEnvelope({
        eventType: "reconciliation_lease_release_rejected",
        occurredAt: releasedAt,
        workItem,
        policyReference: policy.policyReference,
        claimantReference: suppliedLease.claimantReference,
        lease: suppliedLease,
        decisionReason: "stale_lease"
      })
    };
  }

  if (isExpiredAt(suppliedLease, releasedAt)) {
    return {
      disposition: "rejected",
      reason: "lease_expired",
      leaseState,
      audit: createAuditEnvelope({
        eventType: "reconciliation_lease_release_rejected",
        occurredAt: releasedAt,
        workItem,
        policyReference: policy.policyReference,
        claimantReference: suppliedLease.claimantReference,
        lease: suppliedLease,
        decisionReason: "lease_expired"
      })
    };
  }

  if (
    iso8601TimestampMs(releasedAt, "releasedAt") <
    iso8601TimestampMs(suppliedLease.claimedAt, "lease.claimedAt")
  ) {
    throw new TypeError(
      "releasedAt cannot be earlier than lease.claimedAt."
    );
  }

  const nextLeaseState: ProviderReconciliationLeaseState = {
    workReference: leaseState.workReference,
    latestGeneration: leaseState.latestGeneration,
    lastReleasedAt: releasedAt
  };

  return {
    disposition: "released",
    leaseState: nextLeaseState,
    audit: createAuditEnvelope({
      eventType: "reconciliation_lease_released",
      occurredAt: releasedAt,
      workItem,
      policyReference: policy.policyReference,
      claimantReference: suppliedLease.claimantReference,
      lease: suppliedLease
    })
  };
}

/**
 * Completes reconciliation only when the supplied worker still owns the
 * current unexpired fencing generation.
 *
 * A stale or expired worker receives a pure rejection and never reaches the
 * domain completion path. The provider observation itself therefore cannot
 * bypass lease ownership.
 */
export function completeClaimedProviderReconciliationWork(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly credentialBinding: ProviderCredentialBinding;
  readonly workItem: ProviderReconciliationWorkItem;
  readonly leaseState: ProviderReconciliationLeaseState;
  readonly lease: ProviderReconciliationWorkLease;
  readonly observation: ProviderReconciliationObservation;
  readonly policy: ProviderReconciliationLeasePolicy;
}): ProviderReconciliationClaimedCompletionDecision {
  const workItem =
    validateProviderReconciliationWorkItem(input.workItem);
  const policy = validatePolicy(input.policy);
  const leaseState = validateLeaseState(workItem, input.leaseState);
  const suppliedLease = validateLease(input.lease);
  requireLeasePolicyBinding(suppliedLease, policy);
  const checkedAt = requireIso8601Timestamp(
    input.observation.checkedAt,
    "observation.checkedAt"
  );

  if (!leaseMatchesActive(leaseState, suppliedLease)) {
    return {
      disposition: "rejected",
      reason: "stale_lease",
      leaseState,
      audit: createAuditEnvelope({
        eventType: "reconciliation_lease_completion_rejected",
        occurredAt: checkedAt,
        workItem,
        policyReference: policy.policyReference,
        claimantReference: suppliedLease.claimantReference,
        lease: suppliedLease,
        decisionReason: "stale_lease"
      })
    };
  }

  if (isExpiredAt(suppliedLease, checkedAt)) {
    return {
      disposition: "rejected",
      reason: "lease_expired",
      leaseState,
      audit: createAuditEnvelope({
        eventType: "reconciliation_lease_completion_rejected",
        occurredAt: checkedAt,
        workItem,
        policyReference: policy.policyReference,
        claimantReference: suppliedLease.claimantReference,
        lease: suppliedLease,
        decisionReason: "lease_expired"
      })
    };
  }

  const completion = completeProviderReconciliationWork({
    intent: input.intent,
    attempt: input.attempt,
    credentialBinding: input.credentialBinding,
    workItem,
    observation: input.observation
  });

  const nextLeaseState: ProviderReconciliationLeaseState = {
    workReference: leaseState.workReference,
    latestGeneration: leaseState.latestGeneration,
    lastReleasedAt: checkedAt
  };

  return {
    disposition: "completed",
    leaseState: nextLeaseState,
    completion,
    audit: createAuditEnvelope({
      eventType: "reconciliation_lease_completed",
      occurredAt: checkedAt,
      workItem: completion.workItem,
      policyReference: policy.policyReference,
      claimantReference: suppliedLease.claimantReference,
      lease: suppliedLease
    })
  };
}
export {
  validateLease as validateProviderReconciliationWorkLease,
  validateLeaseState as validateProviderReconciliationLeaseState
};
