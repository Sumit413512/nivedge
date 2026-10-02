import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertTypeError(action, expectedMessage) {
  let thrown = null;

  try {
    action();
  } catch (error) {
    thrown = error;
  }

  assert(
    thrown instanceof TypeError,
    `Expected TypeError, received ${thrown?.constructor?.name ?? "nothing"}.`
  );
  assert(
    expectedMessage.test(thrown.message),
    `Unexpected TypeError message: ${thrown.message}`
  );
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-reconciliation-persistence-adapter-")
);

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/validation.ts",
      "src/domain/provider-correlation.ts",
      "src/domain/broker.ts",
      "src/domain/execution.ts",
      "src/domain/execution-controls.ts",
      "src/domain/execution-pretrade.ts",
      "src/domain/provider-execution-readiness.ts",
      "src/domain/provider-order-compatibility.ts",
      "src/domain/execution-submission.ts",
      "src/modules/brokers/provider-policy.ts",
      "src/modules/brokers/order-encoder.ts",
      "src/modules/brokers/submission-transport-plan.ts",
      "src/modules/brokers/reconciliation-transport-plan.ts",
      "src/modules/brokers/reconciliation-normalizer.ts",
      "src/modules/brokers/reconciliation-trigger-normalizer.ts",
      "src/modules/brokers/callback-reconciliation-plan.ts",
      "src/modules/brokers/reconciliation-cycle.ts",
      "src/modules/brokers/reconciliation-work-scheduler.ts",
      "src/modules/brokers/reconciliation-work-lease.ts",
      "src/modules/brokers/reconciliation-persistence-command.ts",
      "src/modules/brokers/reconciliation-persistence-adapter.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--outDir",
      tempDir,
      "--skipLibCheck",
      "--ignoreConfig"
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32"
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Persistence-adapter compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const scheduler = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-work-scheduler.js"
    )
  );
  const persistence = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-persistence-command.js"
    )
  );
  const adapterContract = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-persistence-adapter.js"
    )
  );

  const order = {
    instrument: {
      market: "NSE",
      symbol: "INFY",
      instrumentId: "NSE_EQ|INE009A01021",
      brokerInstrumentId: "NSE_EQ|INE009A01021"
    },
    side: "buy",
    quantity: 10,
    orderType: "limit",
    productType: "delivery",
    validity: "day",
    limitPrice: 1500
  };

  const intent = {
    id: "intent-adapter-001",
    userId: "user-001",
    brokerConnectionId: "broker-001",
    opportunityVersionId: "opp-v1",
    status: "unknown_reconciling",
    orderDraft: order,
    orderDraftVersion: 1,
    createdAt: "2026-10-01T10:00:00+05:30",
    expiresAt: "2026-10-01T10:15:00+05:30"
  };

  const attempt = {
    id: "attempt-adapter-001",
    executionIntentId: intent.id,
    confirmationId: "confirmation-adapter-001",
    userId: intent.userId,
    brokerConnectionId: intent.brokerConnectionId,
    orderDraftVersion: intent.orderDraftVersion,
    idempotencyReference:
      "nivedge-submission-v1:intent-adapter-001:1:confirmation-adapter-001",
    orderSnapshot: order,
    status: "unknown_reconciling",
    preparedAt: "2026-10-01T10:03:00+05:30",
    dispatchedAt: "2026-10-01T10:04:00+05:30",
    outcomeObservedAt: "2026-10-01T10:05:00+05:30",
    providerCode: "upstox"
  };

  const scheduleDecision =
    scheduler.scheduleProviderReconciliationWork({
      intent,
      attempt,
      credentialBinding: {
        providerCode: "upstox",
        brokerConnectionId: "broker-001",
        credentialBundleReference:
          "credential-bundle:upstox:broker-001"
      },
      request: {
        reason: "ambiguous_submission_recovery",
        requestReference: "adapter-request-001",
        requestedAt: "2026-10-01T10:05:10+05:30"
      },
      policy: {
        policyReference: "reconciliation-scheduling-policy:v1",
        minimumServerRepeatIntervalSeconds: 30
      },
      existingWorkItems: []
    });

  assert(
    scheduleDecision.disposition === "scheduled",
    "Adapter fixture must produce scheduled reconciliation work."
  );

  const command =
    persistence.createProviderReconciliationSchedulePersistenceCommand({
      intent,
      attempt,
      decision: scheduleDecision,
      observedIdentityWorkItems: []
    });

  const validated =
    adapterContract.validateProviderReconciliationPersistenceCommand(
      command
    );

  assert(
    validated === command,
    "Valid persistence command should be returned unchanged."
  );

  const receiptWrite = command.writes.find(
    (write) => write.kind === "record_command_receipt"
  );
  assert(
    receiptWrite !== undefined,
    "Persistence command fixture must contain a receipt write."
  );
  const receipt = receiptWrite.receipt;

  const descriptors =
    adapterContract.listProviderReconciliationPersistencePreconditions(
      command
    );

  assert(
    descriptors.length === command.preconditions.length &&
      descriptors[0].kind === "command_receipt_absent",
    "Every command precondition must receive a deterministic descriptor."
  );
  assert(
    new Set(
      descriptors.map((descriptor) => descriptor.preconditionReference)
    ).size === descriptors.length,
    "Precondition references must be unique inside one command."
  );

  const workAbsent = descriptors.find(
    (descriptor) => descriptor.kind === "work_reference_absent"
  );
  assert(
    workAbsent !== undefined,
    "Schedule command fixture must include work_reference_absent CAS."
  );

  const applied =
    adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
      command,
      {
        disposition: "applied",
        receipt
      }
    );

  assert(
    applied.disposition === "applied" &&
      applied.commandEffect === "known_applied" &&
      applied.appliedByThisAttempt === true &&
      applied.reloadRequired === false &&
      applied.automaticRetryAllowed === false,
    "Applied result must represent exact known success without enabling automatic retry."
  );

  const alreadyApplied =
    adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
      command,
      {
        disposition: "already_applied",
        receipt
      }
    );

  assert(
    alreadyApplied.disposition === "already_applied" &&
      alreadyApplied.commandEffect === "known_applied" &&
      alreadyApplied.appliedByThisAttempt === false &&
      alreadyApplied.reloadRequired === false,
    "Matching receipt must normalize as idempotent already-applied success."
  );

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "already_applied",
          receipt: {
            ...receipt,
            subjectReference: "wrong-subject"
          }
        }
      ),
    /receipt does not exactly match/
  );

  const conflict =
    adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
      command,
      {
        disposition: "conflict_reload_required",
        failedPreconditionReferences: [
          workAbsent.preconditionReference
        ]
      }
    );

  assert(
    conflict.disposition === "conflict_reload_required" &&
      conflict.failedPreconditions.length === 1 &&
      conflict.failedPreconditions[0].kind ===
        "work_reference_absent" &&
      conflict.commandEffect === "not_applied_by_this_attempt" &&
      conflict.reloadRequired === true &&
      conflict.automaticRetryAllowed === false,
    "CAS conflict must identify the failed command precondition and require reload/recompute."
  );

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "conflict_reload_required",
          failedPreconditionReferences: []
        }
      ),
    /at least one failed precondition/
  );

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "conflict_reload_required",
          failedPreconditionReferences: [
            workAbsent.preconditionReference,
            workAbsent.preconditionReference
          ]
        }
      ),
    /duplicate failed precondition/
  );

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "conflict_reload_required",
          failedPreconditionReferences: [
            "nivedge-reconciliation-persistence-precondition-v1:forged"
          ]
        }
      ),
    /does not belong to the command/
  );

  const receiptAbsent = descriptors.find(
    (descriptor) =>
      descriptor.kind === "command_receipt_absent"
  );
  assert(
    receiptAbsent !== undefined,
    "Command receipt absence descriptor must exist."
  );

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "conflict_reload_required",
          failedPreconditionReferences: [
            receiptAbsent.preconditionReference
          ]
        }
      ),
    /already_applied, not as a generic conflict/
  );

  const adapterError =
    adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
      command,
      {
        disposition: "adapter_error",
        errorCode: "outcome_unknown"
      }
    );

  assert(
    adapterError.disposition === "adapter_error" &&
      adapterError.commandEffect === "unknown" &&
      adapterError.reloadRequired === true &&
      adapterError.automaticRetryAllowed === false,
    "Adapter error must never imply command success or blind retry safety."
  );

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "partial_commit",
          receipt
        }
      ),
    /errorCode is not supported/
  );

  assertTypeError(
    () =>
      adapterContract.validateProviderReconciliationPersistenceCommand({
        ...command,
        atomicity: "best_effort"
      }),
    /atomic\/idempotent\/reload-only safety semantics/
  );

  assertTypeError(
    () =>
      adapterContract.validateProviderReconciliationPersistenceCommand({
        ...command,
        writes: command.writes.filter(
          (write) => write.kind !== "record_command_receipt"
        )
      }),
    /exactly one command-receipt write/
  );

  let receivedCommand = null;
  const successfulAdapter = {
    async executeAtomically(received) {
      receivedCommand = received;
      return {
        disposition: "applied",
        receipt
      };
    }
  };

  const executed =
    await adapterContract.executeProviderReconciliationPersistenceCommand(
      successfulAdapter,
      command
    );

  assert(
    receivedCommand === command &&
      executed.disposition === "applied",
    "Execution wrapper must pass the exact reviewed command to the adapter and normalize its exact receipt."
  );

  const thrown =
    await adapterContract.executeProviderReconciliationPersistenceCommand(
      {
        async executeAtomically() {
          throw new Error(
            "simulated transport exception with sensitive-looking text"
          );
        }
      },
      command
    );

  assert(
    thrown.disposition === "adapter_error" &&
      thrown.errorCode === "adapter_exception" &&
      thrown.commandEffect === "unknown" &&
      thrown.reloadRequired === true &&
      JSON.stringify(thrown).includes("sensitive-looking") === false,
    "Thrown adapter errors must be secret-free, outcome-unknown and reload-required."
  );

  const malformed =
    await adapterContract.executeProviderReconciliationPersistenceCommand(
      {
        async executeAtomically() {
          return {
            disposition: "applied",
            receipt: {
              ...receipt,
              commandReference: "forged-command-reference"
            }
          };
        }
      },
      command
    );

  assert(
    malformed.disposition === "adapter_error" &&
      malformed.errorCode === "invalid_adapter_result" &&
      malformed.commandEffect === "unknown" &&
      malformed.reloadRequired === true,
    "Malformed adapter success must fail closed instead of becoming an applied result."
  );

  const partial =
    await adapterContract.executeProviderReconciliationPersistenceCommand(
      {
        async executeAtomically() {
          return {
            disposition: "partial_commit",
            receipt
          };
        }
      },
      command
    );

  assert(
    partial.disposition === "adapter_error" &&
      partial.errorCode === "invalid_adapter_result" &&
      partial.commandEffect === "unknown",
    "Runtime partial-commit responses must be rejected by the execution wrapper."
  );

  console.log(
    "Provider reconciliation persistence-adapter tests passed: exact receipt idempotency, deterministic failed-precondition references, reload-only conflicts, malformed/partial response rejection, exception uncertainty and no-blind-retry semantics verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
