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

async function assertAsyncTypeError(action, expectedMessage) {
  let thrown = null;
  try {
    await action();
  } catch (error) {
    thrown = error;
  }

  assert(
    thrown instanceof TypeError,
    `Expected async TypeError, received ${thrown?.constructor?.name ?? "nothing"}.`
  );
  assert(
    expectedMessage.test(thrown.message),
    `Unexpected async TypeError message: ${thrown.message}`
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
    "Adapter fixture must schedule reconciliation work."
  );

  const command =
    persistence.createProviderReconciliationSchedulePersistenceCommand({
      intent,
      attempt,
      decision: scheduleDecision,
      observedIdentityWorkItems: []
    });

  const receiptWrite = command.writes.find(
    (write) => write.kind === "record_command_receipt"
  );
  assert(
    receiptWrite !== undefined,
    "Persistence command fixture must retain its deterministic receipt write."
  );
  const receipt = receiptWrite.receipt;

  const validated =
    adapterContract.validateProviderReconciliationPersistenceCommand(
      command
    );
  assert(
    validated.commandReference === command.commandReference,
    "Adapter boundary must accept an untampered canonical command."
  );

  const descriptors =
    adapterContract.listProviderReconciliationPersistencePreconditions(
      command
    );
  assert(
    descriptors.length === command.preconditions.length &&
      descriptors[0].kind === "command_receipt_absent",
    "Precondition descriptors must be deterministic and preserve command order."
  );

  const nonReceiptDescriptor = descriptors.find(
    (descriptor) =>
      descriptor.kind !== "command_receipt_absent"
  );
  assert(
    nonReceiptDescriptor !== undefined,
    "Fixture must contain at least one non-receipt compare-and-set precondition."
  );

  const applied =
    adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
      command,
      {
        disposition: "applied",
        receipt,
        transactionReference: "txn-reconcile-001",
        commitScope: "all_command_writes_and_receipt",
        evaluatedPreconditionCount: command.preconditions.length,
        committedWriteCount: command.writes.length
      }
    );

  assert(
    applied.disposition === "applied" &&
      applied.commandEffect === "known_applied" &&
      applied.appliedByThisAttempt === true &&
      applied.reloadRequired === false &&
      applied.automaticRetryAllowed === false &&
      applied.recoveryAction === "none" &&
      applied.transactionReference === "txn-reconcile-001",
    "Valid atomic applied evidence must normalize to known-applied without reload/retry authority."
  );

  const alreadyApplied =
    adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
      command,
      {
        disposition: "already_applied",
        receipt,
        writesReplayed: false
      }
    );

  assert(
    alreadyApplied.disposition === "already_applied" &&
      alreadyApplied.commandEffect === "known_applied" &&
      alreadyApplied.appliedByThisAttempt === false &&
      alreadyApplied.writesReplayed === false &&
      alreadyApplied.reloadRequired === false,
    "Matching deterministic receipt must normalize to already-applied without replay."
  );

  const conflict =
    adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
      command,
      {
        disposition: "conflict_reload_required",
        failedPreconditionReferences: [
          nonReceiptDescriptor.preconditionReference
        ],
        receiptState: "absent"
      }
    );

  assert(
    conflict.disposition === "conflict_reload_required" &&
      conflict.commandEffect === "not_applied_by_this_attempt" &&
      conflict.reloadRequired === true &&
      conflict.automaticRetryAllowed === false &&
      conflict.recoveryAction === "reload_and_recompute" &&
      conflict.failedPreconditions.length === 1 &&
      conflict.failedPreconditions[0].preconditionReference ===
        nonReceiptDescriptor.preconditionReference,
    "CAS conflict must be explicit, receipt-absent and require reload/recompute."
  );

  const explicitError =
    adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
      command,
      {
        disposition: "adapter_error",
        errorCode: "transaction_failed"
      }
    );

  assert(
    explicitError.disposition === "adapter_error" &&
      explicitError.commandEffect === "unknown" &&
      explicitError.reloadRequired === true &&
      explicitError.automaticRetryAllowed === false &&
      explicitError.recoveryAction ===
        "reload_receipt_and_state_before_retry",
    "Adapter errors must never imply transaction success."
  );

  for (const invalidApplied of [
    {
      disposition: "applied",
      receipt,
      transactionReference: "txn-partial",
      commitScope: "all_command_writes_and_receipt",
      evaluatedPreconditionCount: command.preconditions.length,
      committedWriteCount: command.writes.length - 1
    },
    {
      disposition: "applied",
      receipt,
      transactionReference: "txn-partial",
      commitScope: "partial",
      evaluatedPreconditionCount: command.preconditions.length,
      committedWriteCount: command.writes.length
    },
    {
      disposition: "applied",
      receipt,
      transactionReference: "",
      commitScope: "all_command_writes_and_receipt",
      evaluatedPreconditionCount: command.preconditions.length,
      committedWriteCount: command.writes.length
    }
  ]) {
    assertTypeError(
      () =>
        adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
          command,
          invalidApplied
        ),
      /atomicity|count|transactionReference/
    );
  }

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "already_applied",
          receipt,
          writesReplayed: true
        }
      ),
    /must attest that command writes were not replayed/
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
          },
          writesReplayed: false
        }
      ),
    /does not exactly match/
  );

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "conflict_reload_required",
          failedPreconditionReferences: [
            descriptors[0].preconditionReference
          ],
          receiptState: "absent"
        }
      ),
    /already_applied/
  );

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "conflict_reload_required",
          failedPreconditionReferences: [
            nonReceiptDescriptor.preconditionReference
          ],
          receiptState: "present"
        }
      ),
    /must confirm the deterministic command receipt is absent/
  );

  assertTypeError(
    () =>
      adapterContract.normalizeProviderReconciliationPersistenceAdapterObservation(
        command,
        {
          disposition: "conflict_reload_required",
          failedPreconditionReferences: [
            "nivedge-reconciliation-persistence-precondition-v1:forged"
          ],
          receiptState: "absent"
        }
      ),
    /does not belong to the command/
  );

  const tamperedCommand = {
    ...command,
    writes: command.writes.map((write) =>
      write.kind === "insert_work"
        ? {
            ...write,
            workItem: {
              ...write.workItem,
              requestReference: "tampered-request-reference"
            }
          }
        : write
    )
  };

  assertTypeError(
    () =>
      adapterContract.validateProviderReconciliationPersistenceCommand(
        tamperedCommand
      ),
    /does not match its canonical semantic preconditions\/writes/
  );

  let invalidCommandAdapterCalls = 0;
  await assertAsyncTypeError(
    async () =>
      adapterContract.executeProviderReconciliationPersistenceCommand(
        {
          async executeAtomically() {
            invalidCommandAdapterCalls += 1;
            return {
              disposition: "adapter_error",
              errorCode: "adapter_unavailable"
            };
          }
        },
        tamperedCommand
      ),
    /does not match its canonical semantic preconditions\/writes/
  );
  assert(
    invalidCommandAdapterCalls === 0,
    "Invalid/tampered command must be rejected before the adapter is called."
  );

  const wrapperApplied =
    await adapterContract.executeProviderReconciliationPersistenceCommand(
      {
        async executeAtomically() {
          return {
            disposition: "applied",
            receipt,
            transactionReference: "txn-wrapper-001",
            commitScope: "all_command_writes_and_receipt",
            evaluatedPreconditionCount: command.preconditions.length,
            committedWriteCount: command.writes.length
          };
        }
      },
      command
    );

  assert(
    wrapperApplied.disposition === "applied",
    "Wrapper must preserve a fully validated applied observation."
  );

  const wrapperMalformed =
    await adapterContract.executeProviderReconciliationPersistenceCommand(
      {
        async executeAtomically() {
          return {
            disposition: "applied",
            receipt,
            transactionReference: "txn-wrapper-partial",
            commitScope: "all_command_writes_and_receipt",
            evaluatedPreconditionCount: command.preconditions.length,
            committedWriteCount: command.writes.length - 1
          };
        }
      },
      command
    );

  assert(
    wrapperMalformed.disposition === "adapter_error" &&
      wrapperMalformed.errorCode === "invalid_adapter_result" &&
      wrapperMalformed.commandEffect === "unknown" &&
      wrapperMalformed.reloadRequired === true,
    "Malformed/partial adapter success evidence must degrade to unknown adapter error."
  );

  const wrapperThrow =
    await adapterContract.executeProviderReconciliationPersistenceCommand(
      {
        async executeAtomically() {
          throw new Error("simulated remote transaction uncertainty");
        }
      },
      command
    );

  assert(
    wrapperThrow.disposition === "adapter_error" &&
      wrapperThrow.errorCode === "adapter_exception" &&
      wrapperThrow.commandEffect === "unknown" &&
      wrapperThrow.reloadRequired === true &&
      wrapperThrow.automaticRetryAllowed === false &&
      wrapperThrow.recoveryAction ===
        "reload_receipt_and_state_before_retry",
    "Adapter exceptions must remain unknown-effect and require receipt/state reload."
  );

  const serializedResults = JSON.stringify([
    applied,
    alreadyApplied,
    conflict,
    explicitError,
    wrapperMalformed,
    wrapperThrow
  ]).toLowerCase();

  for (const forbidden of [
    "\"body\"",
    "\"authorization\"",
    "\"access-token\"",
    "\"api-key\"",
    "credential-bundle:",
    "bearer actual-",
    "token actual-"
  ]) {
    assert(
      !serializedResults.includes(forbidden),
      `Persistence adapter results leaked provider/credential material: ${forbidden}`
    );
  }

  console.log(
    "Provider reconciliation persistence-adapter tests passed: canonical command integrity, exact receipt binding, all-or-nothing applied evidence, idempotent already-applied handling, receipt-absent CAS conflicts, tamper rejection and unknown-effect adapter failures verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
