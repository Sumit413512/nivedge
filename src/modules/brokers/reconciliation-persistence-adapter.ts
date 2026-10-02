import {
  type ProviderReconciliationPersistenceCommand,
  type ProviderReconciliationPersistenceCommandReceipt,
  type ProviderReconciliationPersistenceOperation,
  type ProviderReconciliationPersistencePrecondition
} from "./reconciliation-persistence-command";
import {
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";

const SUPPORTED_OPERATIONS = new Set<ProviderReconciliationPersistenceOperation>([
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

export interface ProviderReconciliationPersistencePreconditionDescriptor {
  readonly preconditionReference: string;
  readonly index: number;
  readonly kind: ProviderReconciliationPersistencePrecondition["kind"];
}

export type ProviderReconciliationPersistenceAdapterErrorCode =
  | "adapter_unavailable"
  | "transaction_failed"
  | "outcome_unknown"
  | "receipt_mismatch";

export type ProviderReconciliationPersistenceAdapterObservation =
  | {
      readonly disposition: "applied";
      readonly receipt: ProviderReconciliationPersistenceCommandReceipt;
    }
  | {
      readonly disposition: "already_applied";
      readonly receipt: ProviderReconciliationPersistenceCommandReceipt;
    }
  | {
      readonly disposition: "conflict_reload_required";
      readonly failedPreconditionReferences: readonly string[];
    }
  | {
      readonly disposition: "adapter_error";
      readonly errorCode: ProviderReconciliationPersistenceAdapterErrorCode;
    };

export type ProviderReconciliationPersistenceExecutionResult =
  | {
      readonly disposition: "applied";
      readonly commandReference: string;
      readonly operation: ProviderReconciliationPersistenceOperation;
      readonly subjectReference: string;
      readonly receipt: ProviderReconciliationPersistenceCommandReceipt;
      readonly commandEffect: "known_applied";
      readonly appliedByThisAttempt: true;
      readonly reloadRequired: false;
      readonly automaticRetryAllowed: false;
    }
  | {
      readonly disposition: "already_applied";
      readonly commandReference: string;
      readonly operation: ProviderReconciliationPersistenceOperation;
      readonly subjectReference: string;
      readonly receipt: ProviderReconciliationPersistenceCommandReceipt;
      readonly commandEffect: "known_applied";
      readonly appliedByThisAttempt: false;
      readonly reloadRequired: false;
      readonly automaticRetryAllowed: false;
    }
  | {
      readonly disposition: "conflict_reload_required";
      readonly commandReference: string;
      readonly operation: ProviderReconciliationPersistenceOperation;
      readonly subjectReference: string;
      readonly failedPreconditions: readonly ProviderReconciliationPersistencePreconditionDescriptor[];
      readonly commandEffect: "not_applied_by_this_attempt";
      readonly appliedByThisAttempt: false;
      readonly reloadRequired: true;
      readonly automaticRetryAllowed: false;
    }
  | {
      readonly disposition: "adapter_error";
      readonly commandReference: string;
      readonly operation: ProviderReconciliationPersistenceOperation;
      readonly subjectReference: string;
      readonly errorCode:
        | ProviderReconciliationPersistenceAdapterErrorCode
        | "adapter_exception"
        | "invalid_adapter_result";
      readonly commandEffect: "unknown";
      readonly appliedByThisAttempt: false;
      readonly reloadRequired: true;
      readonly automaticRetryAllowed: false;
    };

export interface ProviderReconciliationPersistenceAdapter {
  /**
   * A concrete adapter must execute one command as exactly one atomic
   * transaction. It must never expose or perform partial command writes.
   */
  executeAtomically(
    command: ProviderReconciliationPersistenceCommand
  ): Promise<ProviderReconciliationPersistenceAdapterObservation>;
}

function requireSupportedOperation(
  value: string
): ProviderReconciliationPersistenceOperation {
  if (!SUPPORTED_OPERATIONS.has(value as ProviderReconciliationPersistenceOperation)) {
    throw new TypeError("Persistence command operation is not supported.");
  }

  return value as ProviderReconciliationPersistenceOperation;
}

function expectedReceipt(
  command: ProviderReconciliationPersistenceCommand
): ProviderReconciliationPersistenceCommandReceipt {
  const receiptWrites = command.writes.filter(
    (write) => write.kind === "record_command_receipt"
  );

  if (receiptWrites.length !== 1) {
    throw new TypeError(
      "Persistence command must contain exactly one command-receipt write."
    );
  }

  const receipt = receiptWrites[0].receipt;

  if (
    receipt.receiptVersion !==
      "nivedge-reconciliation-persistence-receipt-v1" ||
    receipt.commandReference !== command.commandReference ||
    receipt.operation !== command.operation ||
    receipt.subjectReference !== command.subjectReference ||
    receipt.occurredAt !== command.occurredAt
  ) {
    throw new TypeError(
      "Persistence command receipt write does not exactly bind the command."
    );
  }

  return receipt;
}

function requireExactReceipt(
  command: ProviderReconciliationPersistenceCommand,
  receipt: ProviderReconciliationPersistenceCommandReceipt
): ProviderReconciliationPersistenceCommandReceipt {
  const expected = expectedReceipt(command);

  if (
    receipt.receiptVersion !== expected.receiptVersion ||
    receipt.commandReference !== expected.commandReference ||
    receipt.operation !== expected.operation ||
    receipt.subjectReference !== expected.subjectReference ||
    receipt.occurredAt !== expected.occurredAt
  ) {
    throw new TypeError(
      "Persistence adapter receipt does not exactly match the command receipt."
    );
  }

  return receipt;
}

export function validateProviderReconciliationPersistenceCommand(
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

  requireNonEmptyText(
    command.commandReference,
    "command.commandReference"
  );
  if (
    !command.commandReference.startsWith(
      "nivedge-reconciliation-persistence-command-v1:"
    )
  ) {
    throw new TypeError(
      "Persistence command reference has an unsupported namespace."
    );
  }

  requireSupportedOperation(command.operation);
  requireNonEmptyText(
    command.subjectReference,
    "command.subjectReference"
  );
  requireIso8601Timestamp(command.occurredAt, "command.occurredAt");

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

  if (command.preconditions.length === 0) {
    throw new TypeError(
      "Persistence command must retain compare-and-set preconditions."
    );
  }

  const receiptPreconditions = command.preconditions.filter(
    (precondition) => precondition.kind === "command_receipt_absent"
  );

  if (
    receiptPreconditions.length !== 1 ||
    receiptPreconditions[0].commandReference !== command.commandReference
  ) {
    throw new TypeError(
      "Persistence command must contain exactly one matching command-receipt absence precondition."
    );
  }

  expectedReceipt(command);

  return command;
}

export function listProviderReconciliationPersistencePreconditions(
  command: ProviderReconciliationPersistenceCommand
): readonly ProviderReconciliationPersistencePreconditionDescriptor[] {
  const validated =
    validateProviderReconciliationPersistenceCommand(command);

  return validated.preconditions.map((precondition, index) => ({
    preconditionReference:
      `nivedge-reconciliation-persistence-precondition-v1:${validated.commandReference}:${index}:${precondition.kind}`,
    index,
    kind: precondition.kind
  }));
}

function requireConflictDescriptors(input: {
  readonly command: ProviderReconciliationPersistenceCommand;
  readonly failedPreconditionReferences: readonly string[];
}): readonly ProviderReconciliationPersistencePreconditionDescriptor[] {
  if (input.failedPreconditionReferences.length === 0) {
    throw new TypeError(
      "Persistence conflict must identify at least one failed precondition."
    );
  }

  const descriptors =
    listProviderReconciliationPersistencePreconditions(input.command);
  const descriptorByReference = new Map(
    descriptors.map((descriptor) => [
      descriptor.preconditionReference,
      descriptor
    ])
  );
  const seen = new Set<string>();
  const failures: ProviderReconciliationPersistencePreconditionDescriptor[] = [];

  for (const reference of input.failedPreconditionReferences) {
    const normalized = requireNonEmptyText(
      reference,
      "failedPreconditionReference"
    );

    if (seen.has(normalized)) {
      throw new TypeError(
        "Persistence conflict contains duplicate failed precondition references."
      );
    }
    seen.add(normalized);

    const descriptor = descriptorByReference.get(normalized);
    if (descriptor === undefined) {
      throw new TypeError(
        "Persistence conflict references a precondition that does not belong to the command."
      );
    }

    if (descriptor.kind === "command_receipt_absent") {
      throw new TypeError(
        "Matching command receipt must resolve as already_applied, not as a generic conflict."
      );
    }

    failures.push(descriptor);
  }

  return failures.sort((left, right) => left.index - right.index);
}

function requireAdapterErrorCode(
  value: string
): ProviderReconciliationPersistenceAdapterErrorCode {
  if (
    value !== "adapter_unavailable" &&
    value !== "transaction_failed" &&
    value !== "outcome_unknown" &&
    value !== "receipt_mismatch"
  ) {
    throw new TypeError(
      "Persistence adapter errorCode is not supported."
    );
  }

  return value;
}

export function normalizeProviderReconciliationPersistenceAdapterObservation(
  command: ProviderReconciliationPersistenceCommand,
  observation: ProviderReconciliationPersistenceAdapterObservation
): ProviderReconciliationPersistenceExecutionResult {
  const validated =
    validateProviderReconciliationPersistenceCommand(command);

  if (observation.disposition === "applied") {
    return {
      disposition: "applied",
      commandReference: validated.commandReference,
      operation: validated.operation,
      subjectReference: validated.subjectReference,
      receipt: requireExactReceipt(validated, observation.receipt),
      commandEffect: "known_applied",
      appliedByThisAttempt: true,
      reloadRequired: false,
      automaticRetryAllowed: false
    };
  }

  if (observation.disposition === "already_applied") {
    return {
      disposition: "already_applied",
      commandReference: validated.commandReference,
      operation: validated.operation,
      subjectReference: validated.subjectReference,
      receipt: requireExactReceipt(validated, observation.receipt),
      commandEffect: "known_applied",
      appliedByThisAttempt: false,
      reloadRequired: false,
      automaticRetryAllowed: false
    };
  }

  if (observation.disposition === "conflict_reload_required") {
    return {
      disposition: "conflict_reload_required",
      commandReference: validated.commandReference,
      operation: validated.operation,
      subjectReference: validated.subjectReference,
      failedPreconditions: requireConflictDescriptors({
        command: validated,
        failedPreconditionReferences:
          observation.failedPreconditionReferences
      }),
      commandEffect: "not_applied_by_this_attempt",
      appliedByThisAttempt: false,
      reloadRequired: true,
      automaticRetryAllowed: false
    };
  }

  return {
    disposition: "adapter_error",
    commandReference: validated.commandReference,
    operation: validated.operation,
    subjectReference: validated.subjectReference,
    errorCode: requireAdapterErrorCode(observation.errorCode),
    commandEffect: "unknown",
    appliedByThisAttempt: false,
    reloadRequired: true,
    automaticRetryAllowed: false
  };
}

function adapterFailureResult(
  command: ProviderReconciliationPersistenceCommand,
  errorCode: "adapter_exception" | "invalid_adapter_result"
): ProviderReconciliationPersistenceExecutionResult {
  const validated =
    validateProviderReconciliationPersistenceCommand(command);

  return {
    disposition: "adapter_error",
    commandReference: validated.commandReference,
    operation: validated.operation,
    subjectReference: validated.subjectReference,
    errorCode,
    commandEffect: "unknown",
    appliedByThisAttempt: false,
    reloadRequired: true,
    automaticRetryAllowed: false
  };
}

/**
 * Executes one already-reviewed persistence command through a concrete
 * adapter contract.
 *
 * This wrapper never interprets an exception or malformed adapter response as
 * success. Because an exception may occur after a remote commit, adapter
 * exceptions intentionally return commandEffect=unknown and require durable
 * state/receipt reload before any retry.
 */
export async function executeProviderReconciliationPersistenceCommand(
  adapter: ProviderReconciliationPersistenceAdapter,
  command: ProviderReconciliationPersistenceCommand
): Promise<ProviderReconciliationPersistenceExecutionResult> {
  const validated =
    validateProviderReconciliationPersistenceCommand(command);

  let observation: ProviderReconciliationPersistenceAdapterObservation;
  try {
    observation = await adapter.executeAtomically(validated);
  } catch {
    return adapterFailureResult(validated, "adapter_exception");
  }

  try {
    return normalizeProviderReconciliationPersistenceAdapterObservation(
      validated,
      observation
    );
  } catch {
    return adapterFailureResult(
      validated,
      "invalid_adapter_result"
    );
  }
}
