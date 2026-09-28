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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-submission-attempt-"));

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
    `Submission attempt test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const execution = require(join(tempDir, "execution.js"));
  const submission = require(join(tempDir, "execution-submission.js"));
  const executionControls = require(join(tempDir, "execution-controls.js"));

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

  const draft = execution.createExecutionIntent({
    id: "intent-001",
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
    id: "confirmation-001",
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

  const attempt = submission.createExecutionSubmissionAttempt(
    consumed.intent,
    consumed.confirmation,
    "attempt-001"
  );
  const repeatedConstruction = submission.createExecutionSubmissionAttempt(
    consumed.intent,
    consumed.confirmation,
    "attempt-reconstructed-after-request-retry"
  );

  assert(attempt.status === "prepared", "New submission attempt must start prepared.");
  assert(
    attempt.preparedAt === consumed.confirmation.consumedAt,
    "Attempt preparation must bind to confirmation consumption time."
  );
  assert(
    attempt.idempotencyReference === repeatedConstruction.idempotencyReference,
    "Same logical submission must derive the same idempotency reference across retries."
  );
  assert(
    attempt.idempotencyReference.includes("intent-001") &&
      attempt.idempotencyReference.includes("confirmation-001"),
    "Idempotency reference must bind intent and confirmation identity."
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionAttempt(
        confirmed.intent,
        confirmed.confirmation,
        "attempt-invalid-unconsumed"
      ),
    /execution intent status=confirmed/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionAttempt(
        consumed.intent,
        { ...consumed.confirmation, consumedAt: undefined },
        "attempt-invalid-unconsumed"
      ),
    /must be consumed/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionAttempt(
        consumed.intent,
        {
          ...consumed.confirmation,
          consumedAt: "2026-09-28T10:16:00+05:30"
        },
        "attempt-expired"
      ),
    /must be earlier than intent\.expiresAt/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionAttempt(
        consumed.intent,
        { ...consumed.confirmation, orderDraftVersion: 2 },
        "attempt-version-mismatch"
      ),
    /does not match the exact intent\/user\/order-draft version/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:02:59+05:30"
      ),
    /cannot be earlier than attempt\.preparedAt/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        { ...attempt, executionIntentId: "different-intent" },
        "2026-09-28T10:04:00+05:30"
      ),
    /does not match the exact intent\/user\/broker\/order-draft version/
  );


  const dispatched = submission.markExecutionSubmissionAttemptDispatched(
    consumed.intent,
    attempt,
    "2026-09-28T10:04:00+05:30"
  );
  assert(dispatched.status === "dispatched", "Prepared attempt should become dispatched.");

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        dispatched,
        "2026-09-28T10:05:00+05:30"
      ),
    /status=dispatched/
  );

  const enabledControls = {
    global: {
      scope: "global",
      enabled: true,
      controlReference: "global-live-execution-v1",
      checkedAt: "2026-09-28T10:04:10+05:30"
    },
    provider: {
      scope: "provider",
      providerCode: "upstox",
      enabled: true,
      controlReference: "provider-upstox-v1",
      checkedAt: "2026-09-28T10:04:10+05:30"
    },
    accountConnection: {
      scope: "account_connection",
      brokerConnectionId: "broker-001",
      enabled: true,
      controlReference: "account-broker-001-v1",
      checkedAt: "2026-09-28T10:04:10+05:30"
    },
    opportunity: {
      scope: "opportunity",
      opportunityVersionId: "opp-v1",
      enabled: true,
      controlReference: "opportunity-opp-v1-v1",
      checkedAt: "2026-09-28T10:04:10+05:30"
    }
  };

  const permit = executionControls.requireExecutionControlsForLiveSubmission({
    intent: consumed.intent,
    providerCode: "upstox",
    controls: enabledControls,
    evaluatedAt: "2026-09-28T10:04:30+05:30"
  });

  const command = submission.createExecutionSubmissionCommand(
    consumed.intent,
    dispatched,
    permit
  );
  assert(
    command.executionIntentId === "intent-001" &&
      command.submissionAttemptId === "attempt-001",
    "Broker command must derive identity from the durable dispatched attempt."
  );
  assert(
    command.idempotencyReference === attempt.idempotencyReference,
    "Broker command must reuse the stable idempotency reference."
  );
  assert(command.order.quantity === 10, "Broker command must use the canonical order snapshot.");
  assert(
    command.providerCode === "upstox" &&
      command.controlReferences.length === 4,
    "Broker command must retain the resource-bound live execution permit evidence."
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        dispatched,
        undefined
      ),
    /valid live execution control permit is required/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        dispatched,
        {
          ...permit,
          executionIntentId: "different-intent"
        }
      ),
    /does not match the exact intent\/broker\/opportunity binding/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        dispatched,
        {
          ...permit,
          evaluatedAt: "2026-09-28T10:03:59+05:30"
        }
      ),
    /permit\.evaluatedAt cannot be earlier than attempt\.dispatchedAt/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        dispatched,
        {
          ...permit,
          controlReferences: permit.controlReferences.slice(0, 3)
        }
      ),
    /must retain all four control references/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        attempt,
        permit
      ),
    /status=prepared/
  );

  const acknowledged = submission.applyExecutionSubmissionOutcome(
    consumed.intent,
    dispatched,
    {
      status: "broker_acknowledged",
      providerOrderId: "provider-order-001",
      providerRequestId: "provider-request-001",
      acknowledgedAt: "2026-09-28T10:05:00+05:30"
    }
  );
  assert(
    acknowledged.intent.status === "broker_acknowledged" &&
      acknowledged.attempt.status === "broker_acknowledged",
    "Acknowledgement must move both intent and attempt to broker_acknowledged."
  );
  assert(
    acknowledged.attempt.providerOrderId === "provider-order-001",
    "Acknowledged attempt must preserve provider order identity."
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionOutcome(
        consumed.intent,
        dispatched,
        {
          status: "broker_acknowledged",
          providerOrderId: "provider-order-001",
          acknowledgedAt: "2026-09-28T10:03:59+05:30"
        }
      ),
    /cannot be earlier than attempt\.dispatchedAt/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionOutcome(
        consumed.intent,
        dispatched,
        {
          status: "broker_acknowledged",
          providerOrderId: "   ",
          acknowledgedAt: "2026-09-28T10:05:00+05:30"
        }
      ),
    /providerOrderId is required/
  );

  const rejected = submission.applyExecutionSubmissionOutcome(
    consumed.intent,
    dispatched,
    {
      status: "rejected",
      providerRequestId: "provider-request-rejected",
      rejectedAt: "2026-09-28T10:05:00+05:30",
      rejectionReason: "Provider rejected order"
    }
  );
  assert(
    rejected.intent.status === "rejected" &&
      rejected.attempt.status === "rejected",
    "Authoritative rejection must be terminal for intent and attempt."
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionOutcome(
        consumed.intent,
        dispatched,
        {
          status: "rejected",
          rejectedAt: "2026-09-28T10:05:00+05:30",
          rejectionReason: "   "
        }
      ),
    /rejectionReason is required/
  );

  const unknown = submission.applyExecutionSubmissionOutcome(
    consumed.intent,
    dispatched,
    {
      status: "unknown_reconciling",
      providerRequestId: "provider-request-timeout",
      observedAt: "2026-09-28T10:05:00+05:30"
    }
  );
  assert(
    unknown.intent.status === "unknown_reconciling" &&
      unknown.attempt.status === "unknown_reconciling",
    "Ambiguous transport/provider outcome must enter unknown_reconciling."
  );

  const reconciliation =
    submission.createExecutionSubmissionReconciliationContext(
      unknown.intent,
      unknown.attempt
    );
  assert(
    reconciliation.submissionAttemptId === "attempt-001" &&
      reconciliation.idempotencyReference === attempt.idempotencyReference,
    "Reconciliation must retain durable local submission identity."
  );
  assert(
    reconciliation.providerOrderId === undefined,
    "Reconciliation must remain possible without a provider order ID."
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        unknown.intent,
        unknown.attempt,
        "2026-09-28T10:06:00+05:30"
      ),
    /status=unknown_reconciling/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionAttempt(
        unknown.intent,
        consumed.confirmation,
        "attempt-blind-retry"
      ),
    /execution intent status=unknown_reconciling/
  );

  const recoveredUnknown = submission.applyExecutionSubmissionOutcome(
    consumed.intent,
    dispatched,
    {
      status: "unknown_reconciling",
      observedAt: "2026-09-28T10:06:00+05:30"
    }
  );
  const recoveredContext =
    submission.createExecutionSubmissionReconciliationContext(
      recoveredUnknown.intent,
      recoveredUnknown.attempt
    );
  assert(
    recoveredContext.submittedAt === "2026-09-28T10:04:00+05:30",
    "Restart recovery must reconcile from the original dispatch time, not invent a retry."
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionReconciliationContext(
        consumed.intent,
        dispatched
      ),
    /execution intent status=submitting/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionOutcome(
        consumed.intent,
        { ...dispatched, executionIntentId: "different-intent" },
        {
          status: "unknown_reconciling",
          observedAt: "2026-09-28T10:05:00+05:30"
        }
      ),
    /does not match the exact intent\/user\/broker\/order-draft version/
  );

  console.log(
    "Execution submission tests passed: stable idempotency, one-way dispatch, acknowledgement/rejection/unknown outcomes, crash-safe uncertainty and reconciliation without provider order ID verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
