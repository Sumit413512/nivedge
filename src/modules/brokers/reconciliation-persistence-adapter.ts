import {
  validateProviderReconciliationPersistenceCommandIntegrity,
  type ProviderReconciliationPersistenceCommand,
  type ProviderReconciliationPersistenceCommandReceipt,
  type ProviderReconciliationPersistenceOperation,
  type ProviderReconciliationPersistencePrecondition
} from "./reconciliation-persistence-command";
import {
  requireNonEmptyText
} from "../../domain/validation";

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
      readonly transactionReference: string;
      readonly commitScope: "all_command_writes_and_receipt";
      readonly evaluatedPreconditionCount: number;
      readonly committedWriteCount: number;
    }
  | {
      readonly disposition: "already_applied";
      readonly receipt: ProviderReconciliationPersistenceCommandReceipt;
      readonly writesReplayed: false;
    }
  | {
      readonly disposition: "conflict_reload_required";
      readonly failedPreconditionReferences: readonly string[];
      readonly receiptState: "absent";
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
      readonly transactionReference: string;
      readonly commitScope: "all_command_writes_and_receipt";
      readonly evaluatedPreconditionCount: number;
      readonly committedWriteCount: number;
      readonly commandEffect: "known_applied";
      readonly appliedByThisAttempt: true;
      readonly reloadRequired: false;
      readonly automaticRetryAllowed: false;
      readonly recoveryAction: "none";
    }
  | {
      readonly disposition: "already_applied";
      readonly commandReference: string;
      readonly operation: ProviderReconciliationPersistenceOperation;
      readonly subjectReference: string;
      readonly receipt: ProviderReconciliationPersistenceCommandReceipt;
      readonly writesReplayed: false;
      readonly commandEffect: "known_applied";
      readonly appliedByThisAttempt: false;
      readonly reloadRequired: false;
      readonly automaticRetryAllowed: false;
      readonly recoveryAction: "none";
    }
  | {
      readonly disposition: "conflict_reload_required";
      readonly commandReference: string;
      readonly operation: ProviderReconciliationPersistenceOperation;
      readonly subjectReference: string;
      readonly failedPreconditions: readonly ProviderReconciliationPersistencePreconditionDescriptor[];
      readonly receiptState: "absent";
      readonly commandEffect: "not_applied_by_this_attempt";
      readonly appliedByThisAttempt: false;
      readonly reloadRequired: true;
      readonly automaticRetryAllowed: false;
      readonly recoveryAction: "reload_and_recompute";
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
      readonly recoveryAction: "reload_receipt_and_state_before_retry";
    };

export interface ProviderReconciliationPersistenceAdapter {
  /**
   * Concrete persistence is an explicit trust boundary. Implementations must
   * execute one command as exactly one atomic transaction and return only
   * evidence describing that transaction. The caller still validates every
   * observation at runtime before treating it as success.
   */
  executeAtomically(
    command: ProviderReconciliationPersistenceCommand
  ): Promise<unknown>;
}

function isRecord(
  value: unknown
): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireSafeCount(
  value: unknown,
  expected: number,
  name: string
): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value !== expected
  ) {
    throw new TypeError(
      `${name} must exactly equal the command contract count (${expected}).`
    );
  }

  return value;
}

function expectedReceipt(
  command: ProviderReconciliationPersistenceCommand
): ProviderReconciliationPersistenceCommandReceipt {
  const validated =
    validateProviderReconciliationPersistenceCommandIntegrity(command);
  const receiptWrites = validated.writes.filter(
    (write) => write.kind === "record_command_receipt"
  );

  if (receiptWrites.length !== 1) {
    throw new TypeError(
      "Persistence command must contain exactly one command-receipt write."
    );
  }

  return receiptWrites[0].receipt;
}

function requireReceiptShape(
  value: unknown
): ProviderReconciliationPersistenceCommandReceipt {
  if (!isRecord(value)) {
    throw new TypeError(
      "Persistence adapter receipt must be an object."
    );
  }

  const receipt = value as unknown as ProviderReconciliationPersistenceCommandReceipt;

  if (
    receipt.receiptVersion !==
      "nivedge-reconciliation-persistence-receipt-v1" ||
    typeof receipt.commandReference !== "string" ||
    typeof receipt.operation !== "string" ||
    typeof receipt.subjectReference !== "string" ||
    typeof receipt.occurredAt !== "string"
  ) {
    throw new TypeError(
      "Persistence adapter receipt shape is invalid."
    );
  }

  return receipt;
}

function requireExactReceipt(
  command: ProviderReconciliationPersistenceCommand,
  value: unknown
): ProviderReconciliationPersistenceCommandReceipt {
  const receipt = requireReceiptShape(value);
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
  return validateProviderReconciliationPersistenceCommandIntegrity(
    command
  );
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
  value: unknown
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

function requireStringArray(
  value: unknown,
  name: string
): readonly string[] {
  if (!Array.isArray(value)) {
    throw new TypeError(`${name} must be an array.`);
  }

  return value.map((entry, index) => {
    if (typeof entry !== "string") {
      throw new TypeError(
        `${name}[${index}] must be a string.`
      );
    }
    return entry;
  });
}

export function normalizeProviderReconciliationPersistenceAdapterObservation(
  command: ProviderReconciliationPersistenceCommand,
  observation: unknown
): ProviderReconciliationPersistenceExecutionResult {
  const validated =
    validateProviderReconciliationPersistenceCommand(command);

  if (!isRecord(observation)) {
    throw new TypeError(
      "Persistence adapter observation must be an object."
    );
  }

  if (observation.disposition === "applied") {
    if (
      observation.commitScope !==
        "all_command_writes_and_receipt"
    ) {
      throw new TypeError(
        "Applied persistence result must attest all-command-write atomicity."
      );
    }

    const transactionReference = requireNonEmptyText(
      typeof observation.transactionReference === "string"
        ? observation.transactionReference
        : "",
      "observation.transactionReference"
    );

    return {
      disposition: "applied",
      commandReference: validated.commandReference,
      operation: validated.operation,
      subjectReference: validated.subjectReference,
      receipt: requireExactReceipt(
        validated,
        observation.receipt
      ),
      transactionReference,
      commitScope: "all_command_writes_and_receipt",
      evaluatedPreconditionCount: requireSafeCount(
        observation.evaluatedPreconditionCount,
        validated.preconditions.length,
        "observation.evaluatedPreconditionCount"
      ),
      committedWriteCount: requireSafeCount(
        observation.committedWriteCount,
        validated.writes.length,
        "observation.committedWriteCount"
      ),
      commandEffect: "known_applied",
      appliedByThisAttempt: true,
      reloadRequired: false,
      automaticRetryAllowed: false,
      recoveryAction: "none"
    };
  }

  if (observation.disposition === "already_applied") {
    if (observation.writesReplayed !== false) {
      throw new TypeError(
        "Already-applied persistence result must attest that command writes were not replayed."
      );
    }

    return {
      disposition: "already_applied",
      commandReference: validated.commandReference,
      operation: validated.operation,
      subjectReference: validated.subjectReference,
      receipt: requireExactReceipt(
        validated,
        observation.receipt
      ),
      writesReplayed: false,
      commandEffect: "known_applied",
      appliedByThisAttempt: false,
      reloadRequired: false,
      automaticRetryAllowed: false,
      recoveryAction: "none"
    };
  }

  if (observation.disposition === "conflict_reload_required") {
    if (observation.receiptState !== "absent") {
      throw new TypeError(
        "Persistence conflict must confirm the deterministic command receipt is absent."
      );
    }

    const failedPreconditionReferences = requireStringArray(
      observation.failedPreconditionReferences,
      "observation.failedPreconditionReferences"
    );

    return {
      disposition: "conflict_reload_required",
      commandReference: validated.commandReference,
      operation: validated.operation,
      subjectReference: validated.subjectReference,
      failedPreconditions: requireConflictDescriptors({
        command: validated,
        failedPreconditionReferences
      }),
      receiptState: "absent",
      commandEffect: "not_applied_by_this_attempt",
      appliedByThisAttempt: false,
      reloadRequired: true,
      automaticRetryAllowed: false,
      recoveryAction: "reload_and_recompute"
    };
  }

  if (observation.disposition === "adapter_error") {
    return {
      disposition: "adapter_error",
      commandReference: validated.commandReference,
      operation: validated.operation,
      subjectReference: validated.subjectReference,
      errorCode: requireAdapterErrorCode(
        observation.errorCode
      ),
      commandEffect: "unknown",
      appliedByThisAttempt: false,
      reloadRequired: true,
      automaticRetryAllowed: false,
      recoveryAction:
        "reload_receipt_and_state_before_retry"
    };
  }

  throw new TypeError(
    "Persistence adapter disposition is not supported."
  );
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
    automaticRetryAllowed: false,
    recoveryAction:
      "reload_receipt_and_state_before_retry"
  };
}

/**
 * Executes one already-reviewed persistence command through a concrete
 * adapter contract.
 *
 * Exceptions and malformed adapter responses never become success. Because an
 * exception may occur after a remote commit, adapter failures intentionally
 * return commandEffect=unknown and require durable receipt/state reload before
 * any same-command retry or decision recomputation.
 */
export async function executeProviderReconciliationPersistenceCommand(
  adapter: ProviderReconciliationPersistenceAdapter,
  command: ProviderReconciliationPersistenceCommand
): Promise<ProviderReconciliationPersistenceExecutionResult> {
  const validated =
    validateProviderReconciliationPersistenceCommand(command);

  let observation: unknown;
  try {
    observation = await adapter.executeAtomically(validated);
  } catch {
    return adapterFailureResult(
      validated,
      "adapter_exception"
    );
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
