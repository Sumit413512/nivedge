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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-reconciliation-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/execution-submission.ts",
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
    `Reconciliation test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const execution = require(join(tempDir, "execution.js"));
  const submission = require(join(tempDir, "execution-submission.js"));

  const order = {
    instrument: {
      market: "NSE",
      symbol: "INFY",
      instrumentId: "NSE_EQ|INE009A01021"
    },
    side: "buy",
    quantity: 10,
    orderType: "market",
    productType: "delivery"
  };

  function createUnknownAttempt({
    providerOrderId,
    providerRequestId
  } = {}) {
    const draft = execution.createExecutionIntent({
      id: "intent-reconcile",
      userId: "user-001",
      brokerConnectionId: "broker-001",
      opportunityVersionId: "opp-v1",
      orderDraft: order,
      createdAt: "2026-09-28T10:00:00+05:30",
      expiresAt: "2026-09-28T10:15:00+05:30"
    });
    const reviewed = execution.prepareExecutionIntentForConfirmation(
      draft,
      "2026-09-28T10:01:00+05:30"
    );
    const confirmed = execution.confirmExecutionIntent(reviewed, {
      id: "confirmation-reconcile",
      userId: "user-001",
      orderDraftVersion: 1,
      confirmedAt: "2026-09-28T10:02:00+05:30",
      confirmationNonceHash: "nonce-hash"
    });
    const consumed = execution.consumeExecutionConfirmationForSubmission(
      confirmed.intent,
      confirmed.confirmation,
      "2026-09-28T10:03:00+05:30"
    );
    const prepared = submission.createExecutionSubmissionAttempt(
      consumed.intent,
      consumed.confirmation,
      "attempt-reconcile"
    );
    const dispatched = submission.markExecutionSubmissionAttemptDispatched(
      consumed.intent,
      prepared,
      "2026-09-28T10:04:00+05:30"
    );
    return submission.applyExecutionSubmissionOutcome(
      consumed.intent,
      dispatched,
      {
        status: "unknown_reconciling",
        ...(providerOrderId === undefined ? {} : { providerOrderId }),
        ...(providerRequestId === undefined ? {} : { providerRequestId }),
        observedAt: "2026-09-28T10:05:00+05:30"
      }
    );
  }

  const unknown = createUnknownAttempt();

  const stillUnknown =
    submission.applyExecutionSubmissionReconciliationOutcome(
      unknown.intent,
      unknown.attempt,
      {
        resolution: "still_unknown",
        checkedAt: "2026-09-28T10:06:00+05:30"
      }
    );

  assert(
    stillUnknown.intent.status === "unknown_reconciling" &&
      stillUnknown.attempt.status === "unknown_reconciling",
    "still_unknown must remain non-retry-safe."
  );
  assert(
    stillUnknown.attempt.lastReconciledAt ===
      "2026-09-28T10:06:00+05:30",
    "still_unknown must record reconciliation time."
  );

  const stillUnknownAgain =
    submission.applyExecutionSubmissionReconciliationOutcome(
      stillUnknown.intent,
      stillUnknown.attempt,
      {
        resolution: "still_unknown",
        checkedAt: "2026-09-28T10:07:00+05:30"
      }
    );
  assert(
    stillUnknownAgain.attempt.lastReconciledAt ===
      "2026-09-28T10:07:00+05:30",
    "Repeated reconciliation must advance monotonically."
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        stillUnknownAgain.intent,
        stillUnknownAgain.attempt,
        {
          resolution: "still_unknown",
          checkedAt: "2026-09-28T10:06:59+05:30"
        }
      ),
    /checkedAt cannot be earlier than attempt\.lastReconciledAt/
  );

  const conflict =
    submission.applyExecutionSubmissionReconciliationOutcome(
      stillUnknownAgain.intent,
      stillUnknownAgain.attempt,
      {
        resolution: "conflict",
        checkedAt: "2026-09-28T10:08:00+05:30",
        conflictReason: "Multiple plausible provider orders matched.",
        candidateProviderOrderIds: [
          " provider-order-a ",
          "provider-order-a",
          "provider-order-b"
        ]
      }
    );

  assert(
    conflict.intent.status === "unknown_reconciling" &&
      conflict.attempt.status === "unknown_reconciling",
    "Conflict must remain non-retry-safe."
  );
  assert(
    conflict.attempt.lastConflictCandidateProviderOrderIds.length === 2,
    "Conflict provider order candidates should be normalized and deduplicated."
  );
  assert(
    conflict.attempt.lastConflictReason ===
      "Multiple plausible provider orders matched.",
    "Conflict reason must be retained as evidence."
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        unknown.attempt,
        {
          resolution: "conflict",
          checkedAt: "2026-09-28T10:06:00+05:30",
          conflictReason: "No usable candidate.",
          candidateProviderOrderIds: []
        }
      ),
    /must contain at least one provider order ID/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        unknown.attempt,
        {
          resolution: "conflict",
          checkedAt: "2026-09-28T10:06:00+05:30",
          conflictReason: "   ",
          candidateProviderOrderIds: ["provider-order-a"]
        }
      ),
    /conflictReason is required/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        conflict.intent,
        conflict.attempt,
        {
          resolution: "still_unknown",
          checkedAt: "2026-09-28T10:09:00+05:30"
        }
      ) &&
      submission.createExecutionSubmissionAttempt(
        conflict.intent,
        {
          id: "confirmation-reconcile",
          intentId: "intent-reconcile",
          userId: "user-001",
          orderDraftVersion: 1,
          confirmedAt: "2026-09-28T10:02:00+05:30",
          confirmationNonceHash: "nonce-hash",
          consumedAt: "2026-09-28T10:03:00+05:30"
        },
        "attempt-retry"
      ),
    /execution intent status=unknown_reconciling/
  );

  const matchedFilled =
    submission.applyExecutionSubmissionReconciliationOutcome(
      unknown.intent,
      unknown.attempt,
      {
        resolution: "matched",
        checkedAt: "2026-09-28T10:06:00+05:30",
        providerOrderId: "provider-order-filled",
        normalizedStatus: "filled"
      }
    );

  assert(
    matchedFilled.intent.status === "filled",
    "Matched filled reconciliation must advance the execution intent to filled."
  );
  assert(
    matchedFilled.attempt.status === "broker_acknowledged" &&
      matchedFilled.attempt.providerOrderId === "provider-order-filled",
    "Matched non-rejected order must establish provider association on the attempt."
  );

  const matchedRejected =
    submission.applyExecutionSubmissionReconciliationOutcome(
      unknown.intent,
      unknown.attempt,
      {
        resolution: "matched",
        checkedAt: "2026-09-28T10:06:00+05:30",
        providerOrderId: "provider-order-rejected",
        normalizedStatus: "rejected",
        rejectionReason: "Exchange rejected order"
      }
    );

  assert(
    matchedRejected.intent.status === "rejected" &&
      matchedRejected.attempt.status === "rejected",
    "Matched rejected reconciliation must become terminal rejected state."
  );
  assert(
    matchedRejected.attempt.rejectionReason === "Exchange rejected order",
    "Matched rejection reason must be preserved."
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        unknown.attempt,
        {
          resolution: "matched",
          checkedAt: "2026-09-28T10:06:00+05:30",
          providerOrderId: "provider-order-invalid",
          normalizedStatus: "rejected"
        }
      ),
    /rejectionReason must be a non-empty string/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        unknown.attempt,
        {
          resolution: "matched",
          checkedAt: "2026-09-28T10:06:00+05:30",
          providerOrderId: "provider-order-invalid",
          normalizedStatus: "mystery_state"
        }
      ),
    /normalizedStatus is not supported/
  );

  const unknownWithProviderOrder = createUnknownAttempt({
    providerOrderId: "provider-order-original"
  });

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknownWithProviderOrder.intent,
        unknownWithProviderOrder.attempt,
        {
          resolution: "matched",
          checkedAt: "2026-09-28T10:06:00+05:30",
          providerOrderId: "provider-order-different",
          normalizedStatus: "broker_acknowledged"
        }
      ),
    /providerOrderId conflicts with provider identity already recorded/
  );

  const unknownWithRequest = createUnknownAttempt({
    providerRequestId: "provider-request-original"
  });

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknownWithRequest.intent,
        unknownWithRequest.attempt,
        {
          resolution: "matched",
          checkedAt: "2026-09-28T10:06:00+05:30",
          providerOrderId: "provider-order-1",
          providerRequestId: "provider-request-different",
          normalizedStatus: "broker_acknowledged"
        }
      ),
    /providerRequestId conflicts with provider identity already recorded/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        { ...unknown.intent, status: "submitting" },
        unknown.attempt,
        {
          resolution: "still_unknown",
          checkedAt: "2026-09-28T10:06:00+05:30"
        }
      ),
    /execution intent status=submitting/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        { ...unknown.attempt, status: "dispatched" },
        {
          resolution: "still_unknown",
          checkedAt: "2026-09-28T10:06:00+05:30"
        }
      ),
    /submission attempt status=dispatched/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        unknown.attempt,
        {
          resolution: "mystery_resolution",
          checkedAt: "2026-09-28T10:06:00+05:30"
        }
      ),
    /reconciliation resolution is not supported/
  );

  console.log(
    "Execution reconciliation tests passed: monotonic still-unknown checks, conflict evidence, matched normalized states, provider identity consistency and no retry reopening verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
