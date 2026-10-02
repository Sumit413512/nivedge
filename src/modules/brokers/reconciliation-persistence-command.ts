/// <reference types="node" />
import { createHash } from "node:crypto";
import type { ExecutionIntent } from "../../domain/execution";
import type { ExecutionSubmissionAttempt } from "../../domain/execution-submission";
import { requireIso8601Timestamp, requireNonEmptyText } from "../../domain/validation";
import {
  validateProviderReconciliationWorkItem,
  type ProviderReconciliationAuditEnvelope,
  type ProviderReconciliationScheduleDecision,
  type ProviderReconciliationWorkItem
} from "./reconciliation-work-scheduler";
import {
  validateProviderReconciliationLeaseState,
  validateProviderReconciliationWorkLease,
  type ProviderReconciliationClaimedCompletionDecision,
  type ProviderReconciliationLeaseAuditEnvelope,
  type ProviderReconciliationLeaseClaimDecision,
  type ProviderReconciliationLeaseReleaseDecision,
  type ProviderReconciliationLeaseRenewalDecision,
  type ProviderReconciliationLeaseState
} from "./reconciliation-work-lease";

export type ProviderReconciliationPersistenceOperation =
  | "schedule_work"
  | "record_schedule_decision"
  | "claim_work"
  | "record_claim_decision"
  | "renew_lease"
  | "record_renewal_decision"
  | "release_lease"
  | "record_release_decision"
  | "complete_work"
  | "record_completion_decision";

export type ProviderReconciliationPersistencePrecondition =
  | {
      readonly kind: "command_receipt_absent";
      readonly commandReference: string;
    }
  | {
      readonly kind: "execution_state_matches";
      readonly executionIntentId: string;
      readonly submissionAttemptId: string;
      readonly expectedSnapshotReference: string;
    }
  | {
      readonly kind: "identity_workset_matches";
      readonly identityReference: string;
      readonly expectedSnapshotReference: string;
      readonly expectedWork: readonly {
        readonly workReference: string;
        readonly workSnapshotReference: string;
      }[];
    }
  | {
      readonly kind: "work_reference_absent";
      readonly workReference: string;
    }
  | {
      readonly kind: "work_snapshot_matches";
      readonly workReference: string;
      readonly expectedSnapshotReference: string;
    }
  | {
      readonly kind: "lease_state_matches";
      readonly workReference: string;
      readonly expectedSnapshotReference: string;
      readonly expectedLatestGeneration: number;
      readonly expectedActiveLeaseReference?: string;
      readonly expectedLastReleasedAt?: string;
    }
  | {
      readonly kind: "audit_reference_absent";
      readonly auditReference: string;
    };

export type ProviderReconciliationPersistenceWrite =
  | {
      readonly kind: "insert_work";
      readonly workItem: ProviderReconciliationWorkItem;
    }
  | {
      readonly kind: "replace_work";
      readonly workItem: ProviderReconciliationWorkItem;
    }
  | {
      readonly kind: "put_lease_state";
      readonly leaseState: ProviderReconciliationLeaseState;
    }
  | {
      readonly kind: "replace_execution_state";
      readonly intent: ExecutionIntent;
      readonly attempt: ExecutionSubmissionAttempt;
    }
  | {
      readonly kind: "append_work_audit";
      readonly audit: ProviderReconciliationAuditEnvelope;
    }
  | {
      readonly kind: "append_lease_audit";
      readonly audit: ProviderReconciliationLeaseAuditEnvelope;
    }
  | {
      readonly kind: "record_command_receipt";
      readonly receipt: ProviderReconciliationPersistenceCommandReceipt;
    };

export interface ProviderReconciliationPersistenceCommandReceipt {
  readonly receiptVersion: "nivedge-reconciliation-persistence-receipt-v1";
  readonly commandReference: string;
  readonly operation: ProviderReconciliationPersistenceOperation;
  readonly subjectReference: string;
  readonly occurredAt: string;
}

export interface ProviderReconciliationPersistenceCommand {
  readonly commandVersion: "nivedge-reconciliation-persistence-command-v1";
  readonly commandReference: string;
  readonly operation: ProviderReconciliationPersistenceOperation;
  readonly subjectReference: string;
  readonly occurredAt: string;
  readonly atomicity: "all_or_nothing";
  readonly retrySemantics: "receipt_idempotent";
  readonly conflictSemantics: "reload_and_recompute";
  readonly preconditions: readonly ProviderReconciliationPersistencePrecondition[];
  readonly writes: readonly ProviderReconciliationPersistenceWrite[];
  readonly authoritativeExecutionEvidence: false;
  readonly automaticResubmissionAllowed: false;
}

type CanonicalJson =
  | null
  | boolean
  | number
  | string
  | readonly CanonicalJson[]
  | { readonly [key: string]: CanonicalJson };

function canonicalize(value: unknown, name = "value"): CanonicalJson {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError(`${name} contains a non-finite number.`);
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((entry, index) =>
      canonicalize(entry, `${name}[${index}]`)
    );
  }

  if (typeof value === "object" && value !== null) {
    const source = value as Readonly<Record<string, unknown>>;
    const result: Record<string, CanonicalJson> = {};

    for (const key of Object.keys(source).sort()) {
      const entry = source[key];
      if (entry === undefined) continue;
      result[key] = canonicalize(entry, `${name}.${key}`);
    }

    return result;
  }

  throw new TypeError(`${name} contains unsupported non-JSON data.`);
}

function hashCanonical(namespace: string, value: unknown): string {
  const hash = createHash("sha256");
  hash.update(namespace, "utf8");
  hash.update("\u0000", "utf8");
  hash.update(JSON.stringify(canonicalize(value)), "utf8");
  return hash.digest("hex");
}

function snapshotReference(namespace: string, value: unknown): string {
  return `${namespace}:${hashCanonical(namespace, value)}`;
}

function workSnapshotReference(
  workItem: ProviderReconciliationWorkItem
): string {
  return snapshotReference(
    "nivedge-reconciliation-work-snapshot-v1",
    validateProviderReconciliationWorkItem(workItem)
  );
}

function leaseStateSnapshotReference(
  workItem: ProviderReconciliationWorkItem,
  leaseState: ProviderReconciliationLeaseState | undefined
): string {
  return snapshotReference(
    "nivedge-reconciliation-lease-state-snapshot-v1",
    validateProviderReconciliationLeaseState(workItem, leaseState)
  );
}

function executionStateSnapshotReference(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt
): string {
  return snapshotReference(
    "nivedge-reconciliation-execution-state-snapshot-v1",
    { intent, attempt }
  );
}

function requireNonNegativeSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${name} must be a non-negative safe integer.`);
  }
  return value;
}

function requireExecutionBinding(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly workItem: ProviderReconciliationWorkItem;
}): void {
  const workItem = validateProviderReconciliationWorkItem(input.workItem);
  const reconciliation = workItem.cycle.reconciliation;

  if (
    reconciliation.executionIntentId !== input.intent.id ||
    reconciliation.submissionAttemptId !== input.attempt.id ||
    reconciliation.brokerConnectionId !== input.intent.brokerConnectionId ||
    input.attempt.executionIntentId !== input.intent.id ||
    input.attempt.brokerConnectionId !== input.intent.brokerConnectionId ||
    input.attempt.providerCode !== reconciliation.providerCode
  ) {
    throw new TypeError(
      "Persistence command inputs do not bind the same execution intent, submission attempt, broker connection and provider."
    );
  }
}

function requireWorkAudit(
  audit: ProviderReconciliationAuditEnvelope,
  input: {
    readonly intent: ExecutionIntent;
    readonly attempt: ExecutionSubmissionAttempt;
    readonly identityReference: string;
    readonly expectedEventType: ProviderReconciliationAuditEnvelope["eventType"];
    readonly expectedWorkReference: string | undefined;
    readonly expectedRequestReference?: string;
    readonly expectedRequestReason?: ProviderReconciliationAuditEnvelope["requestReason"];
  }
): ProviderReconciliationAuditEnvelope {
  if (
    audit.authoritativeExecutionEvidence !== false ||
    audit.automaticResubmissionAllowed !== false
  ) {
    throw new TypeError(
      "Work audit does not preserve reconciliation-only safety invariants."
    );
  }

  if (
    audit.eventType !== input.expectedEventType ||
    audit.executionIntentId !== input.intent.id ||
    audit.submissionAttemptId !== input.attempt.id ||
    audit.brokerConnectionId !== input.intent.brokerConnectionId ||
    audit.providerCode !== input.attempt.providerCode ||
    audit.identityReference !== input.identityReference ||
    audit.workReference !== input.expectedWorkReference ||
    (input.expectedRequestReference !== undefined &&
      audit.requestReference !== input.expectedRequestReference) ||
    (input.expectedRequestReason !== undefined &&
      audit.requestReason !== input.expectedRequestReason)
  ) {
    throw new TypeError(
      "Work audit does not match the persistence command event/execution/work/request identity."
    );
  }

  requireNonEmptyText(audit.auditReference, "audit.auditReference");
  requireIso8601Timestamp(audit.occurredAt, "audit.occurredAt");
  return audit;
}

function requireLeaseAudit(
  audit: ProviderReconciliationLeaseAuditEnvelope,
  input: {
    readonly intent: ExecutionIntent;
    readonly attempt: ExecutionSubmissionAttempt;
    readonly workItem: ProviderReconciliationWorkItem;
    readonly expectedEventType: ProviderReconciliationLeaseAuditEnvelope["eventType"];
  }
): ProviderReconciliationLeaseAuditEnvelope {
  if (
    audit.authoritativeExecutionEvidence !== false ||
    audit.automaticResubmissionAllowed !== false
  ) {
    throw new TypeError(
      "Lease audit does not preserve reconciliation-only safety invariants."
    );
  }

  const reconciliation = input.workItem.cycle.reconciliation;

  if (
    audit.eventType !== input.expectedEventType ||
    audit.executionIntentId !== input.intent.id ||
    audit.submissionAttemptId !== input.attempt.id ||
    audit.brokerConnectionId !== input.intent.brokerConnectionId ||
    audit.providerCode !== input.attempt.providerCode ||
    audit.workReference !== input.workItem.workReference ||
    audit.identityReference !== input.workItem.identityReference ||
    audit.requestReference !== input.workItem.requestReference ||
    audit.requestReason !== input.workItem.requestReason ||
    audit.providerCode !== reconciliation.providerCode
  ) {
    throw new TypeError(
      "Lease audit does not match the persistence command event/execution/work/request identity."
    );
  }

  requireNonEmptyText(audit.auditReference, "audit.auditReference");
  requireIso8601Timestamp(audit.occurredAt, "audit.occurredAt");
  return audit;
}

function requireObservedIdentityWorkItems(input: {
  readonly identityReference: string;
  readonly workItems: readonly ProviderReconciliationWorkItem[];
}): readonly ProviderReconciliationWorkItem[] {
  const validated = input.workItems.map(
    validateProviderReconciliationWorkItem
  );

  for (const workItem of validated) {
    if (workItem.identityReference !== input.identityReference) {
      throw new TypeError(
        "Observed identity work set contains work from a different reconciliation identity."
      );
    }
  }

  const seen = new Set<string>();
  for (const workItem of validated) {
    if (seen.has(workItem.workReference)) {
      throw new TypeError(
        "Observed identity work set contains a duplicate workReference."
      );
    }
    seen.add(workItem.workReference);
  }

  return [...validated].sort((left, right) =>
    left.workReference.localeCompare(right.workReference)
  );
}

function identityWorkSetPrecondition(input: {
  readonly identityReference: string;
  readonly workItems: readonly ProviderReconciliationWorkItem[];
}): Extract<
  ProviderReconciliationPersistencePrecondition,
  { readonly kind: "identity_workset_matches" }
> {
  const workItems = requireObservedIdentityWorkItems(input);
  const expectedWork = workItems.map((workItem) => ({
    workReference: workItem.workReference,
    workSnapshotReference: workSnapshotReference(workItem)
  }));

  return {
    kind: "identity_workset_matches",
    identityReference: input.identityReference,
    expectedSnapshotReference: snapshotReference(
      "nivedge-reconciliation-identity-workset-snapshot-v1",
      {
        identityReference: input.identityReference,
        expectedWork
      }
    ),
    expectedWork
  };
}

function workSnapshotPrecondition(
  workItem: ProviderReconciliationWorkItem
): Extract<
  ProviderReconciliationPersistencePrecondition,
  { readonly kind: "work_snapshot_matches" }
> {
  const validated = validateProviderReconciliationWorkItem(workItem);
  return {
    kind: "work_snapshot_matches",
    workReference: validated.workReference,
    expectedSnapshotReference: workSnapshotReference(validated)
  };
}

function leaseStatePrecondition(input: {
  readonly workItem: ProviderReconciliationWorkItem;
  readonly leaseState?: ProviderReconciliationLeaseState;
}): Extract<
  ProviderReconciliationPersistencePrecondition,
  { readonly kind: "lease_state_matches" }
> {
  const state = validateProviderReconciliationLeaseState(
    input.workItem,
    input.leaseState
  );
  requireNonNegativeSafeInteger(
    state.latestGeneration,
    "leaseState.latestGeneration"
  );

  return {
    kind: "lease_state_matches",
    workReference: state.workReference,
    expectedSnapshotReference: leaseStateSnapshotReference(
      input.workItem,
      input.leaseState
    ),
    expectedLatestGeneration: state.latestGeneration,
    ...(state.activeLease === undefined
      ? {}
      : {
          expectedActiveLeaseReference:
            validateProviderReconciliationWorkLease(
              state.activeLease
            ).leaseReference
        }),
    ...(state.lastReleasedAt === undefined
      ? {}
      : { expectedLastReleasedAt: state.lastReleasedAt })
  };
}

function executionStatePrecondition(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
}): Extract<
  ProviderReconciliationPersistencePrecondition,
  { readonly kind: "execution_state_matches" }
> {
  return {
    kind: "execution_state_matches",
    executionIntentId: requireNonEmptyText(
      input.intent.id,
      "intent.id"
    ),
    submissionAttemptId: requireNonEmptyText(
      input.attempt.id,
      "attempt.id"
    ),
    expectedSnapshotReference: executionStateSnapshotReference(
      input.intent,
      input.attempt
    )
  };
}

function auditAbsentPreconditions(
  audits: readonly (
    | ProviderReconciliationAuditEnvelope
    | ProviderReconciliationLeaseAuditEnvelope
  )[]
): readonly Extract<
  ProviderReconciliationPersistencePrecondition,
  { readonly kind: "audit_reference_absent" }
>[] {
  const refs = new Set<string>();
  return audits.map((audit) => {
    const auditReference = requireNonEmptyText(
      audit.auditReference,
      "audit.auditReference"
    );
    if (refs.has(auditReference)) {
      throw new TypeError(
        "Persistence command contains duplicate audit references."
      );
    }
    refs.add(auditReference);
    return {
      kind: "audit_reference_absent" as const,
      auditReference
    };
  });
}

const SUPPORTED_PERSISTENCE_OPERATIONS = new Set<string>([
  "schedule_work",
  "record_schedule_decision",
  "claim_work",
  "record_claim_decision",
  "renew_lease",
  "record_renewal_decision",
  "release_lease",
  "record_release_decision",
  "complete_work",
  "record_completion_decision"
]);

const SUPPORTED_PERSISTENCE_PRECONDITION_KINDS = new Set<string>([
  "command_receipt_absent",
  "execution_state_matches",
  "identity_workset_matches",
  "work_reference_absent",
  "work_snapshot_matches",
  "lease_state_matches",
  "audit_reference_absent"
]);

const SUPPORTED_PERSISTENCE_WRITE_KINDS = new Set<string>([
  "insert_work",
  "replace_work",
  "put_lease_state",
  "replace_execution_state",
  "append_work_audit",
  "append_lease_audit",
  "record_command_receipt"
]);

function finalizeCommand(input: {
  readonly operation: ProviderReconciliationPersistenceOperation;
  readonly subjectReference: string;
  readonly occurredAt: string;
  readonly preconditions: readonly ProviderReconciliationPersistencePrecondition[];
  readonly writes: readonly ProviderReconciliationPersistenceWrite[];
}): ProviderReconciliationPersistenceCommand {
  const operation = input.operation;
  const subjectReference = requireNonEmptyText(
    input.subjectReference,
    "subjectReference"
  );
  const occurredAt = requireIso8601Timestamp(input.occurredAt, "occurredAt");

  const commandReference =
    `nivedge-reconciliation-persistence-command-v1:${hashCanonical(
      "nivedge-reconciliation-persistence-command-v1",
      {
        operation,
        subjectReference,
        occurredAt,
        preconditions: input.preconditions,
        writes: input.writes
      }
    )}`;

  const receipt: ProviderReconciliationPersistenceCommandReceipt = {
    receiptVersion: "nivedge-reconciliation-persistence-receipt-v1",
    commandReference,
    operation,
    subjectReference,
    occurredAt
  };

  return {
    commandVersion: "nivedge-reconciliation-persistence-command-v1",
    commandReference,
    operation,
    subjectReference,
    occurredAt,
    atomicity: "all_or_nothing",
    retrySemantics: "receipt_idempotent",
    conflictSemantics: "reload_and_recompute",
    preconditions: [
      {
        kind: "command_receipt_absent",
        commandReference
      },
      ...input.preconditions
    ],
    writes: [
      ...input.writes,
      {
        kind: "record_command_receipt",
        receipt
      }
    ],
    authoritativeExecutionEvidence: false,
    automaticResubmissionAllowed: false
  };
}

export function validateProviderReconciliationPersistenceCommandIntegrity(
  command: ProviderReconciliationPersistenceCommand
): ProviderReconciliationPersistenceCommand {
  if (
    command.commandVersion !==
      "nivedge-reconciliation-persistence-command-v1"
  ) {
    throw new TypeError(
      "Persistence command version is not supported."
    );
  }

  const commandReference = requireNonEmptyText(
    command.commandReference,
    "command.commandReference"
  );
  const operation = requireNonEmptyText(
    command.operation,
    "command.operation"
  );
  if (!SUPPORTED_PERSISTENCE_OPERATIONS.has(operation)) {
    throw new TypeError(
      "Persistence command operation is not supported."
    );
  }

  const subjectReference = requireNonEmptyText(
    command.subjectReference,
    "command.subjectReference"
  );
  const occurredAt = requireIso8601Timestamp(
    command.occurredAt,
    "command.occurredAt"
  );

  if (
    command.atomicity !== "all_or_nothing" ||
    command.retrySemantics !== "receipt_idempotent" ||
    command.conflictSemantics !== "reload_and_recompute" ||
    command.authoritativeExecutionEvidence !== false ||
    command.automaticResubmissionAllowed !== false
  ) {
    throw new TypeError(
      "Persistence command does not preserve atomic/idempotent/reload-only safety semantics."
    );
  }

  if (
    !Array.isArray(command.preconditions) ||
    command.preconditions.length < 2
  ) {
    throw new TypeError(
      "Persistence command must retain receipt and compare-and-set preconditions."
    );
  }

  if (!Array.isArray(command.writes) || command.writes.length < 2) {
    throw new TypeError(
      "Persistence command must retain semantic writes plus its command receipt."
    );
  }

  for (const precondition of command.preconditions) {
    if (
      typeof precondition !== "object" ||
      precondition === null ||
      !SUPPORTED_PERSISTENCE_PRECONDITION_KINDS.has(
        String((precondition as { readonly kind?: unknown }).kind)
      )
    ) {
      throw new TypeError(
        "Persistence command contains an unsupported precondition kind."
      );
    }
  }

  for (const write of command.writes) {
    if (
      typeof write !== "object" ||
      write === null ||
      !SUPPORTED_PERSISTENCE_WRITE_KINDS.has(
        String((write as { readonly kind?: unknown }).kind)
      )
    ) {
      throw new TypeError(
        "Persistence command contains an unsupported write kind."
      );
    }
  }

  const receiptPreconditions = command.preconditions.filter(
    (precondition) => precondition.kind === "command_receipt_absent"
  );
  if (
    receiptPreconditions.length !== 1 ||
    command.preconditions[0].kind !== "command_receipt_absent" ||
    receiptPreconditions[0].commandReference !== commandReference
  ) {
    throw new TypeError(
      "Persistence command must begin with exactly one matching command-receipt absence precondition."
    );
  }

  const receiptWrites = command.writes.filter(
    (write) => write.kind === "record_command_receipt"
  );
  const finalWrite = command.writes[command.writes.length - 1];

  if (
    receiptWrites.length !== 1 ||
    finalWrite.kind !== "record_command_receipt"
  ) {
    throw new TypeError(
      "Persistence command must end with exactly one command-receipt write."
    );
  }

  const semanticPreconditions = command.preconditions.slice(1);
  const semanticWrites = command.writes.slice(0, -1);
  const expectedCommandReference =
    `nivedge-reconciliation-persistence-command-v1:${hashCanonical(
      "nivedge-reconciliation-persistence-command-v1",
      {
        operation,
        subjectReference,
        occurredAt,
        preconditions: semanticPreconditions,
        writes: semanticWrites
      }
    )}`;

  if (commandReference !== expectedCommandReference) {
    throw new TypeError(
      "Persistence command reference does not match its canonical semantic preconditions/writes."
    );
  }

  const receipt = finalWrite.receipt;
  if (
    receipt.receiptVersion !==
      "nivedge-reconciliation-persistence-receipt-v1" ||
    receipt.commandReference !== commandReference ||
    receipt.operation !== operation ||
    receipt.subjectReference !== subjectReference ||
    receipt.occurredAt !== occurredAt
  ) {
    throw new TypeError(
      "Persistence command receipt write does not exactly bind the canonical command."
    );
  }

  return command;
}

export function createProviderReconciliationSchedulePersistenceCommand(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly decision: ProviderReconciliationScheduleDecision;
  readonly observedIdentityWorkItems: readonly ProviderReconciliationWorkItem[];
}): ProviderReconciliationPersistenceCommand {
  const audit = input.decision.audit;
  const identityReference = requireNonEmptyText(
    audit.identityReference,
    "decision.audit.identityReference"
  );
  const observedWorkItems = requireObservedIdentityWorkItems({
    identityReference,
    workItems: input.observedIdentityWorkItems
  });

  const commonPreconditions: ProviderReconciliationPersistencePrecondition[] = [
    executionStatePrecondition({
      intent: input.intent,
      attempt: input.attempt
    }),
    identityWorkSetPrecondition({
      identityReference,
      workItems: observedWorkItems
    })
  ];

  if (input.decision.disposition === "scheduled") {
    const workItem = validateProviderReconciliationWorkItem(
      input.decision.workItem
    );
    requireExecutionBinding({
      intent: input.intent,
      attempt: input.attempt,
      workItem
    });
    if (workItem.identityReference !== identityReference) {
      throw new TypeError(
        "Scheduled work identity does not match its scheduling audit."
      );
    }

    const workAudit = requireWorkAudit(audit, {
      intent: input.intent,
      attempt: input.attempt,
      identityReference,
      expectedEventType: "reconciliation_work_scheduled",
      expectedWorkReference: workItem.workReference,
      expectedRequestReference: workItem.requestReference,
      expectedRequestReason: workItem.requestReason
    });

    if (
      observedWorkItems.some(
        (observed) =>
          observed.workReference === workItem.workReference
      )
    ) {
      throw new TypeError(
        "Scheduled persistence command cannot insert a workReference already present in the observed identity work set."
      );
    }

    return finalizeCommand({
      operation: "schedule_work",
      subjectReference: workItem.workReference,
      occurredAt: workAudit.occurredAt,
      preconditions: [
        ...commonPreconditions,
        {
          kind: "work_reference_absent",
          workReference: workItem.workReference
        },
        ...auditAbsentPreconditions([workAudit])
      ],
      writes: [
        {
          kind: "insert_work",
          workItem
        },
        {
          kind: "append_work_audit",
          audit: workAudit
        }
      ]
    });
  }

  const workAudit = requireWorkAudit(audit, {
    intent: input.intent,
    attempt: input.attempt,
    identityReference,
    expectedEventType:
      input.decision.disposition === "deduplicated"
        ? "reconciliation_work_deduplicated"
        : "reconciliation_work_deferred",
    expectedWorkReference: undefined
  });

  if (input.decision.disposition === "deduplicated") {
    const duplicateOfWorkReference =
      input.decision.duplicateOfWorkReference;
    const duplicate = observedWorkItems.find(
      (workItem) =>
        workItem.workReference === duplicateOfWorkReference
    );
    if (duplicate === undefined) {
      throw new TypeError(
        "Deduplicated persistence command must retain the duplicate target inside the observed identity work set."
      );
    }
  }

  return finalizeCommand({
    operation: "record_schedule_decision",
    subjectReference: identityReference,
    occurredAt: workAudit.occurredAt,
    preconditions: [
      ...commonPreconditions,
      ...auditAbsentPreconditions([workAudit])
    ],
    writes: [
      {
        kind: "append_work_audit",
        audit: workAudit
      }
    ]
  });
}

export function createProviderReconciliationClaimPersistenceCommand(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly observedWorkItem: ProviderReconciliationWorkItem;
  readonly observedLeaseState?: ProviderReconciliationLeaseState;
  readonly decision: ProviderReconciliationLeaseClaimDecision;
}): ProviderReconciliationPersistenceCommand {
  const observedWorkItem = validateProviderReconciliationWorkItem(
    input.observedWorkItem
  );
  requireExecutionBinding({
    intent: input.intent,
    attempt: input.attempt,
    workItem: observedWorkItem
  });
  const observedLeaseState =
    validateProviderReconciliationLeaseState(
      observedWorkItem,
      input.observedLeaseState
    );
  const leaseAudit = requireLeaseAudit(input.decision.audit, {
    intent: input.intent,
    attempt: input.attempt,
    workItem: observedWorkItem,
    expectedEventType:
      input.decision.disposition === "claimed"
        ? input.decision.mode === "initial_claim"
          ? "reconciliation_lease_claimed"
          : "reconciliation_lease_reclaimed"
        : input.decision.disposition === "busy"
          ? "reconciliation_lease_busy"
          : "reconciliation_lease_not_claimable"
  });

  const commonPreconditions: ProviderReconciliationPersistencePrecondition[] = [
    executionStatePrecondition({
      intent: input.intent,
      attempt: input.attempt
    }),
    workSnapshotPrecondition(observedWorkItem),
    leaseStatePrecondition({
      workItem: observedWorkItem,
      leaseState: observedLeaseState
    })
  ];

  if (input.decision.disposition !== "claimed") {
    return finalizeCommand({
      operation: "record_claim_decision",
      subjectReference: observedWorkItem.workReference,
      occurredAt: leaseAudit.occurredAt,
      preconditions: [
        ...commonPreconditions,
        ...auditAbsentPreconditions([leaseAudit])
      ],
      writes: [
        {
          kind: "append_lease_audit",
          audit: leaseAudit
        }
      ]
    });
  }

  const nextWorkItem = validateProviderReconciliationWorkItem(
    input.decision.workItem
  );
  const nextLeaseState =
    validateProviderReconciliationLeaseState(
      nextWorkItem,
      input.decision.leaseState
    );
  const nextLease = validateProviderReconciliationWorkLease(
    input.decision.lease
  );

  if (
    nextWorkItem.workReference !== observedWorkItem.workReference ||
    nextLeaseState.workReference !== observedWorkItem.workReference ||
    nextLease.workReference !== observedWorkItem.workReference ||
    nextLeaseState.activeLease?.leaseReference !==
      nextLease.leaseReference ||
    nextLease.generation !== observedLeaseState.latestGeneration + 1
  ) {
    throw new TypeError(
      "Claim decision does not represent the next fenced ownership state for the observed work/lease snapshot."
    );
  }

  if (
    observedWorkItem.status === "scheduled" &&
    input.decision.workStartedAudit === undefined
  ) {
    throw new TypeError(
      "Initial scheduled-to-running lease claim must retain the work-start audit."
    );
  }

  if (
    observedWorkItem.status === "running" &&
    input.decision.workStartedAudit !== undefined
  ) {
    throw new TypeError(
      "Reclaim of already-running work must not emit a second work-start audit."
    );
  }

  const workAudits: ProviderReconciliationAuditEnvelope[] = [];
  if (input.decision.workStartedAudit !== undefined) {
    workAudits.push(
      requireWorkAudit(input.decision.workStartedAudit, {
        intent: input.intent,
        attempt: input.attempt,
        identityReference: observedWorkItem.identityReference,
        expectedEventType: "reconciliation_work_started",
        expectedWorkReference: observedWorkItem.workReference,
        expectedRequestReference: observedWorkItem.requestReference,
        expectedRequestReason: observedWorkItem.requestReason
      })
    );
  }

  const allAudits = [...workAudits, leaseAudit];

  return finalizeCommand({
    operation: "claim_work",
    subjectReference: observedWorkItem.workReference,
    occurredAt: leaseAudit.occurredAt,
    preconditions: [
      ...commonPreconditions,
      ...auditAbsentPreconditions(allAudits)
    ],
    writes: [
      ...(nextWorkItem.status !== observedWorkItem.status ||
      nextWorkItem.startedAt !== observedWorkItem.startedAt
        ? [
            {
              kind: "replace_work" as const,
              workItem: nextWorkItem
            }
          ]
        : []),
      {
        kind: "put_lease_state",
        leaseState: nextLeaseState
      },
      ...workAudits.map((audit) => ({
        kind: "append_work_audit" as const,
        audit
      })),
      {
        kind: "append_lease_audit",
        audit: leaseAudit
      }
    ]
  });
}

export function createProviderReconciliationRenewalPersistenceCommand(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly observedWorkItem: ProviderReconciliationWorkItem;
  readonly observedLeaseState: ProviderReconciliationLeaseState;
  readonly decision: ProviderReconciliationLeaseRenewalDecision;
}): ProviderReconciliationPersistenceCommand {
  const workItem = validateProviderReconciliationWorkItem(
    input.observedWorkItem
  );
  requireExecutionBinding({
    intent: input.intent,
    attempt: input.attempt,
    workItem
  });
  const observedLeaseState =
    validateProviderReconciliationLeaseState(
      workItem,
      input.observedLeaseState
    );
  const leaseAudit = requireLeaseAudit(input.decision.audit, {
    intent: input.intent,
    attempt: input.attempt,
    workItem,
    expectedEventType:
      input.decision.disposition === "renewed"
        ? "reconciliation_lease_renewed"
        : "reconciliation_lease_renewal_rejected"
  });

  const commonPreconditions: ProviderReconciliationPersistencePrecondition[] = [
    executionStatePrecondition({
      intent: input.intent,
      attempt: input.attempt
    }),
    workSnapshotPrecondition(workItem),
    leaseStatePrecondition({
      workItem,
      leaseState: observedLeaseState
    })
  ];

  if (input.decision.disposition !== "renewed") {
    return finalizeCommand({
      operation: "record_renewal_decision",
      subjectReference: workItem.workReference,
      occurredAt: leaseAudit.occurredAt,
      preconditions: [
        ...commonPreconditions,
        ...auditAbsentPreconditions([leaseAudit])
      ],
      writes: [
        {
          kind: "append_lease_audit",
          audit: leaseAudit
        }
      ]
    });
  }

  const nextLeaseState =
    validateProviderReconciliationLeaseState(
      workItem,
      input.decision.leaseState
    );
  const renewedLease = validateProviderReconciliationWorkLease(
    input.decision.lease
  );
  const previousLease = observedLeaseState.activeLease;

  if (
    previousLease === undefined ||
    nextLeaseState.latestGeneration !==
      observedLeaseState.latestGeneration ||
    renewedLease.generation !==
      observedLeaseState.latestGeneration ||
    nextLeaseState.activeLease?.leaseReference !==
      renewedLease.leaseReference ||
    renewedLease.leaseReference === previousLease.leaseReference
  ) {
    throw new TypeError(
      "Renewal decision does not preserve the current fencing generation while replacing active lease evidence."
    );
  }

  return finalizeCommand({
    operation: "renew_lease",
    subjectReference: workItem.workReference,
    occurredAt: leaseAudit.occurredAt,
    preconditions: [
      ...commonPreconditions,
      ...auditAbsentPreconditions([leaseAudit])
    ],
    writes: [
      {
        kind: "put_lease_state",
        leaseState: nextLeaseState
      },
      {
        kind: "append_lease_audit",
        audit: leaseAudit
      }
    ]
  });
}

export function createProviderReconciliationReleasePersistenceCommand(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly observedWorkItem: ProviderReconciliationWorkItem;
  readonly observedLeaseState: ProviderReconciliationLeaseState;
  readonly decision: ProviderReconciliationLeaseReleaseDecision;
}): ProviderReconciliationPersistenceCommand {
  const workItem = validateProviderReconciliationWorkItem(
    input.observedWorkItem
  );
  requireExecutionBinding({
    intent: input.intent,
    attempt: input.attempt,
    workItem
  });
  const observedLeaseState =
    validateProviderReconciliationLeaseState(
      workItem,
      input.observedLeaseState
    );
  const leaseAudit = requireLeaseAudit(input.decision.audit, {
    intent: input.intent,
    attempt: input.attempt,
    workItem,
    expectedEventType:
      input.decision.disposition === "released"
        ? "reconciliation_lease_released"
        : "reconciliation_lease_release_rejected"
  });

  const commonPreconditions: ProviderReconciliationPersistencePrecondition[] = [
    executionStatePrecondition({
      intent: input.intent,
      attempt: input.attempt
    }),
    workSnapshotPrecondition(workItem),
    leaseStatePrecondition({
      workItem,
      leaseState: observedLeaseState
    })
  ];

  if (input.decision.disposition !== "released") {
    return finalizeCommand({
      operation: "record_release_decision",
      subjectReference: workItem.workReference,
      occurredAt: leaseAudit.occurredAt,
      preconditions: [
        ...commonPreconditions,
        ...auditAbsentPreconditions([leaseAudit])
      ],
      writes: [
        {
          kind: "append_lease_audit",
          audit: leaseAudit
        }
      ]
    });
  }

  const nextLeaseState =
    validateProviderReconciliationLeaseState(
      workItem,
      input.decision.leaseState
    );

  if (
    observedLeaseState.activeLease === undefined ||
    nextLeaseState.activeLease !== undefined ||
    nextLeaseState.latestGeneration !==
      observedLeaseState.latestGeneration ||
    nextLeaseState.lastReleasedAt === undefined
  ) {
    throw new TypeError(
      "Release decision does not clear current ownership while preserving the fencing generation and release evidence."
    );
  }

  return finalizeCommand({
    operation: "release_lease",
    subjectReference: workItem.workReference,
    occurredAt: leaseAudit.occurredAt,
    preconditions: [
      ...commonPreconditions,
      ...auditAbsentPreconditions([leaseAudit])
    ],
    writes: [
      {
        kind: "put_lease_state",
        leaseState: nextLeaseState
      },
      {
        kind: "append_lease_audit",
        audit: leaseAudit
      }
    ]
  });
}

export function createProviderReconciliationCompletionPersistenceCommand(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly observedWorkItem: ProviderReconciliationWorkItem;
  readonly observedLeaseState: ProviderReconciliationLeaseState;
  readonly decision: ProviderReconciliationClaimedCompletionDecision;
}): ProviderReconciliationPersistenceCommand {
  const observedWorkItem = validateProviderReconciliationWorkItem(
    input.observedWorkItem
  );
  requireExecutionBinding({
    intent: input.intent,
    attempt: input.attempt,
    workItem: observedWorkItem
  });
  const observedLeaseState =
    validateProviderReconciliationLeaseState(
      observedWorkItem,
      input.observedLeaseState
    );
  const leaseAudit = requireLeaseAudit(input.decision.audit, {
    intent: input.intent,
    attempt: input.attempt,
    workItem: observedWorkItem,
    expectedEventType:
      input.decision.disposition === "completed"
        ? "reconciliation_lease_completed"
        : "reconciliation_lease_completion_rejected"
  });

  const commonPreconditions: ProviderReconciliationPersistencePrecondition[] = [
    executionStatePrecondition({
      intent: input.intent,
      attempt: input.attempt
    }),
    workSnapshotPrecondition(observedWorkItem),
    leaseStatePrecondition({
      workItem: observedWorkItem,
      leaseState: observedLeaseState
    })
  ];

  if (input.decision.disposition !== "completed") {
    return finalizeCommand({
      operation: "record_completion_decision",
      subjectReference: observedWorkItem.workReference,
      occurredAt: leaseAudit.occurredAt,
      preconditions: [
        ...commonPreconditions,
        ...auditAbsentPreconditions([leaseAudit])
      ],
      writes: [
        {
          kind: "append_lease_audit",
          audit: leaseAudit
        }
      ]
    });
  }

  const completedWorkItem = validateProviderReconciliationWorkItem(
    input.decision.completion.workItem
  );
  const nextLeaseState =
    validateProviderReconciliationLeaseState(
      completedWorkItem,
      input.decision.leaseState
    );
  const workAudit = requireWorkAudit(
    input.decision.completion.audit,
    {
      intent: input.intent,
      attempt: input.attempt,
      identityReference: observedWorkItem.identityReference,
      expectedEventType: "reconciliation_work_completed",
      expectedWorkReference: observedWorkItem.workReference,
      expectedRequestReference: observedWorkItem.requestReference,
      expectedRequestReason: observedWorkItem.requestReason
    }
  );
  const nextIntent = input.decision.completion.application.result.intent;
  const nextAttempt = input.decision.completion.application.result.attempt;

  requireExecutionBinding({
    intent: nextIntent,
    attempt: nextAttempt,
    workItem: completedWorkItem
  });

  if (
    nextIntent.userId !== input.intent.userId ||
    nextIntent.brokerConnectionId !== input.intent.brokerConnectionId ||
    nextIntent.orderDraftVersion !== input.intent.orderDraftVersion ||
    nextAttempt.userId !== input.attempt.userId ||
    nextAttempt.brokerConnectionId !== input.attempt.brokerConnectionId ||
    nextAttempt.orderDraftVersion !== input.attempt.orderDraftVersion ||
    completedWorkItem.workReference !==
      observedWorkItem.workReference ||
    completedWorkItem.status !== "completed" ||
    observedWorkItem.status !== "running" ||
    nextLeaseState.activeLease !== undefined ||
    nextLeaseState.latestGeneration !==
      observedLeaseState.latestGeneration ||
    nextIntent.id !== input.intent.id ||
    nextAttempt.id !== input.attempt.id
  ) {
    throw new TypeError(
      "Completion decision does not atomically bind the observed running work, current fencing generation and resulting execution state."
    );
  }

  return finalizeCommand({
    operation: "complete_work",
    subjectReference: observedWorkItem.workReference,
    occurredAt: leaseAudit.occurredAt,
    preconditions: [
      ...commonPreconditions,
      ...auditAbsentPreconditions([workAudit, leaseAudit])
    ],
    writes: [
      {
        kind: "replace_work",
        workItem: completedWorkItem
      },
      {
        kind: "put_lease_state",
        leaseState: nextLeaseState
      },
      {
        kind: "replace_execution_state",
        intent: nextIntent,
        attempt: nextAttempt
      },
      {
        kind: "append_work_audit",
        audit: workAudit
      },
      {
        kind: "append_lease_audit",
        audit: leaseAudit
      }
    ]
  });
}
