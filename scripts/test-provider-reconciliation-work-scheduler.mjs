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
  join(tmpdir(), "nivedge-reconciliation-work-scheduler-")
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
    `Reconciliation-work scheduler compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const submission = require(
    join(tempDir, "domain", "execution-submission.js")
  );
  const triggerNormalizer = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-trigger-normalizer.js"
    )
  );
  const scheduler = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-work-scheduler.js"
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

  function unknownState(overrides = {}) {
    const intent = {
      id: "intent-work-001",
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
      id: "attempt-work-001",
      executionIntentId: intent.id,
      confirmationId: "confirmation-work-001",
      userId: intent.userId,
      brokerConnectionId: intent.brokerConnectionId,
      orderDraftVersion: intent.orderDraftVersion,
      idempotencyReference:
        "nivedge-submission-v1:intent-work-001:1:confirmation-work-001",
      orderSnapshot: order,
      status: "unknown_reconciling",
      preparedAt: "2026-10-01T10:03:00+05:30",
      dispatchedAt: "2026-10-01T10:04:00+05:30",
      outcomeObservedAt: "2026-10-01T10:05:00+05:30",
      providerCode: "upstox",
      ...overrides
    };

    return { intent, attempt };
  }

  function credentialBinding(overrides = {}) {
    return {
      providerCode: "upstox",
      brokerConnectionId: "broker-001",
      credentialBundleReference: "credential-bundle:upstox:broker-001",
      ...overrides
    };
  }

  const policy = {
    policyReference: "reconciliation-scheduling-policy:v1",
    minimumServerRepeatIntervalSeconds: 30
  };

  function callbackTrigger(state, bodyOverrides = {}, receivedAt = "2026-10-01T10:05:20+05:30") {
    const reconciliation =
      submission.createExecutionSubmissionReconciliationContext(
        state.intent,
        state.attempt
      );
    const body = {
      update_type: "order",
      order_id: "provider-order-001",
      tag: reconciliation.providerCorrelationReference,
      status: "open",
      ...bodyOverrides
    };

    for (const [key, value] of Object.entries(body)) {
      if (value === undefined) delete body[key];
    }

    const result =
      triggerNormalizer.normalizeProviderCallbackToReconciliationTrigger({
        providerCode: "upstox",
        receivedAt,
        body
      });

    assert(
      result.disposition === "reconcile",
      "Callback fixture must normalize to a reconciliation trigger."
    );

    return result.trigger;
  }

  const baseState = unknownState();

  const scheduled = scheduler.scheduleProviderReconciliationWork({
    ...baseState,
    credentialBinding: credentialBinding(),
    request: {
      reason: "ambiguous_submission_recovery",
      requestReference: "reconcile-request-001",
      requestedAt: "2026-10-01T10:05:10+05:30"
    },
    policy,
    existingWorkItems: []
  });

  assert(
    scheduled.disposition === "scheduled",
    "Initial recovery request must schedule reconciliation work."
  );
  assert(
    scheduled.workItem.status === "scheduled" &&
      scheduled.workItem.cycle.source === "server_requested",
    "Scheduled recovery work must use a server-requested reconciliation cycle."
  );
  assert(
    scheduled.audit.eventType === "reconciliation_work_scheduled" &&
      scheduled.audit.authoritativeExecutionEvidence === false &&
      scheduled.audit.automaticResubmissionAllowed === false,
    "Scheduling audit must retain reconciliation-only safety invariants."
  );

  const inFlightDuplicate = scheduler.scheduleProviderReconciliationWork({
    ...baseState,
    credentialBinding: credentialBinding(),
    request: {
      reason: "manual_recheck",
      requestReference: "manual-request-while-inflight",
      requestedAt: "2026-10-01T10:05:15+05:30"
    },
    policy,
    existingWorkItems: [scheduled.workItem]
  });

  assert(
    inFlightDuplicate.disposition === "deduplicated" &&
      inFlightDuplicate.reason === "reconciliation_in_flight" &&
      inFlightDuplicate.duplicateOfWorkReference ===
        scheduled.workItem.workReference,
    "Manual/server work must coalesce behind an existing in-flight reconciliation."
  );

  const started = scheduler.markProviderReconciliationWorkStarted({
    workItem: scheduled.workItem,
    startedAt: "2026-10-01T10:05:20+05:30"
  });

  assert(
    started.workItem.status === "running" &&
      started.audit.eventType === "reconciliation_work_started",
    "Scheduled reconciliation work must transition explicitly to running."
  );

  assertTypeError(
    () =>
      scheduler.markProviderReconciliationWorkStarted({
        workItem: scheduled.workItem,
        startedAt: "2026-10-01T10:05:09+05:30"
      }),
    /startedAt cannot be earlier/
  );

  const completedUnknown = scheduler.completeProviderReconciliationWork({
    ...baseState,
    credentialBinding: credentialBinding(),
    workItem: started.workItem,
    observation: {
      providerCode: "upstox",
      checkedAt: "2026-10-01T10:06:00+05:30",
      transportState: "transport_unknown"
    }
  });

  assert(
    completedUnknown.workItem.status === "completed" &&
      completedUnknown.workItem.outcomeSummary.resolution ===
        "still_unknown" &&
      completedUnknown.application.result.intent.status ===
        "unknown_reconciling",
    "Transport ambiguity must complete the read-only work item while keeping execution unknown/non-retry-safe."
  );
  assert(
    completedUnknown.audit.eventType ===
      "reconciliation_work_completed" &&
      completedUnknown.audit.outcomeResolution === "still_unknown",
    "Completion audit must summarize the normalized domain outcome without raw provider payload."
  );

  const stateAfterUnknown = completedUnknown.application.result;

  const recentManual = scheduler.scheduleProviderReconciliationWork({
    intent: stateAfterUnknown.intent,
    attempt: stateAfterUnknown.attempt,
    credentialBinding: credentialBinding(),
    request: {
      reason: "manual_recheck",
      requestReference: "manual-request-recent",
      requestedAt: "2026-10-01T10:06:10+05:30"
    },
    policy,
    existingWorkItems: [completedUnknown.workItem]
  });

  assert(
    recentManual.disposition === "deduplicated" &&
      recentManual.reason === "recent_reconciliation_completed",
    "Non-callback requests inside the explicit repeat interval must coalesce behind recent completed work."
  );

  const exactCutoffManual = scheduler.scheduleProviderReconciliationWork({
    intent: stateAfterUnknown.intent,
    attempt: stateAfterUnknown.attempt,
    credentialBinding: credentialBinding(),
    request: {
      reason: "periodic_recheck",
      requestReference: "periodic-request-at-cutoff",
      requestedAt: "2026-10-01T10:06:30+05:30"
    },
    policy,
    existingWorkItems: [completedUnknown.workItem]
  });

  assert(
    exactCutoffManual.disposition === "scheduled",
    "A server request exactly at the minimum-repeat cutoff must be eligible to schedule."
  );

  const exactServerRequestDuplicate =
    scheduler.scheduleProviderReconciliationWork({
      intent: stateAfterUnknown.intent,
      attempt: stateAfterUnknown.attempt,
      credentialBinding: credentialBinding(),
      request: {
        reason: "ambiguous_submission_recovery",
        requestReference: "reconcile-request-001",
        requestedAt: "2026-10-01T10:07:00+05:30"
      },
      policy,
      existingWorkItems: [completedUnknown.workItem]
    });

  assert(
    exactServerRequestDuplicate.disposition === "deduplicated" &&
      exactServerRequestDuplicate.reason === "exact_request_duplicate",
    "The same non-callback request reference must remain idempotent even after the repeat interval expires."
  );

  const callback = callbackTrigger(
    stateAfterUnknown,
    {},
    "2026-10-01T10:06:10+05:30"
  );
  const callbackScheduled = scheduler.scheduleProviderReconciliationWork({
    intent: stateAfterUnknown.intent,
    attempt: stateAfterUnknown.attempt,
    credentialBinding: credentialBinding(),
    request: {
      reason: "provider_callback",
      requestedAt: "2026-10-01T10:06:10+05:30",
      callbackTrigger: callback
    },
    policy,
    existingWorkItems: [completedUnknown.workItem]
  });

  assertTypeError(
    () =>
      scheduler.scheduleProviderReconciliationWork({
        intent: stateAfterUnknown.intent,
        attempt: stateAfterUnknown.attempt,
        credentialBinding: credentialBinding(),
        request: {
          reason: "provider_callback",
          requestedAt: "2026-10-01T10:06:09+05:30",
          callbackTrigger: callback
        },
        policy,
        existingWorkItems: [completedUnknown.workItem]
      }),
    /cannot be earlier than callbackTrigger\.receivedAt/
  );

  assert(
    callbackScheduled.disposition === "scheduled" &&
      callbackScheduled.workItem.cycle.source === "provider_callback" &&
      callbackScheduled.workItem.cycle.providerOrderIdSource ===
        "correlation_bound_callback_candidate",
    "A new callback fingerprint must be allowed to wake reconciliation even inside the server repeat interval."
  );

  const callbackStarted = scheduler.markProviderReconciliationWorkStarted({
    workItem: callbackScheduled.workItem,
    startedAt: "2026-10-01T10:06:11+05:30"
  });

  const callbackCompletedUnknown =
    scheduler.completeProviderReconciliationWork({
      intent: stateAfterUnknown.intent,
      attempt: stateAfterUnknown.attempt,
      credentialBinding: credentialBinding(),
      workItem: callbackStarted.workItem,
      observation: {
        providerCode: "upstox",
        checkedAt: "2026-10-01T10:06:20+05:30",
        transportState: "transport_unknown"
      }
    });

  const exactCallbackDuplicate =
    scheduler.scheduleProviderReconciliationWork({
      intent: callbackCompletedUnknown.application.result.intent,
      attempt: callbackCompletedUnknown.application.result.attempt,
      credentialBinding: credentialBinding(),
      request: {
        reason: "provider_callback",
        requestedAt: "2026-10-01T10:06:25+05:30",
        callbackTrigger: callback
      },
      policy,
      existingWorkItems: [
        completedUnknown.workItem,
        callbackCompletedUnknown.workItem
      ]
    });

  assert(
    exactCallbackDuplicate.disposition === "deduplicated" &&
      exactCallbackDuplicate.reason === "exact_callback_duplicate" &&
      exactCallbackDuplicate.duplicateOfWorkReference ===
        callbackCompletedUnknown.workItem.workReference,
    "The same callback payload fingerprint must remain idempotent after reconciliation work completed."
  );

  const changedCallback = callbackTrigger(
    callbackCompletedUnknown.application.result,
    { status: "complete" },
    "2026-10-01T10:06:26+05:30"
  );
  const changedCallbackScheduled =
    scheduler.scheduleProviderReconciliationWork({
      intent: callbackCompletedUnknown.application.result.intent,
      attempt: callbackCompletedUnknown.application.result.attempt,
      credentialBinding: credentialBinding(),
      request: {
        reason: "provider_callback",
        requestedAt: "2026-10-01T10:06:26+05:30",
        callbackTrigger: changedCallback
      },
      policy,
      existingWorkItems: [
        completedUnknown.workItem,
        callbackCompletedUnknown.workItem
      ]
    });

  assert(
    changedCallbackScheduled.disposition === "scheduled" &&
      changedCallbackScheduled.workItem.deduplicationKey !==
        callbackCompletedUnknown.workItem.deduplicationKey,
    "A different callback fingerprint may wake a new authoritative reconciliation despite a recent completion."
  );

  const badCorrelationCallback = callbackTrigger(
    stateAfterUnknown,
    { tag: "EXTERNAL-TAG" },
    "2026-10-01T10:06:40+05:30"
  );
  const deferred = scheduler.scheduleProviderReconciliationWork({
    intent: stateAfterUnknown.intent,
    attempt: stateAfterUnknown.attempt,
    credentialBinding: credentialBinding(),
    request: {
      reason: "provider_callback",
      requestedAt: "2026-10-01T10:06:40+05:30",
      callbackTrigger: badCorrelationCallback
    },
    policy,
    existingWorkItems: []
  });

  assert(
    deferred.disposition === "deferred" &&
      deferred.reason === "insufficient_callback_binding" &&
      deferred.audit.eventType === "reconciliation_work_deferred",
    "Unbound callback work must fail closed with an auditable defer decision."
  );

  assertTypeError(
    () =>
      scheduler.scheduleProviderReconciliationWork({
        intent: stateAfterUnknown.intent,
        attempt: stateAfterUnknown.attempt,
        credentialBinding: credentialBinding(),
        request: {
          reason: "manual_recheck",
          requestReference: "request-before-completion",
          requestedAt: "2026-10-01T10:05:59+05:30"
        },
        policy,
        existingWorkItems: [completedUnknown.workItem]
      }),
    /cannot be earlier than current durable reconciliation timing evidence/
  );

  assertTypeError(
    () =>
      scheduler.scheduleProviderReconciliationWork({
        intent: stateAfterUnknown.intent,
        attempt: stateAfterUnknown.attempt,
        credentialBinding: credentialBinding(),
        request: {
          reason: "manual_recheck",
          requestReference: "malformed-existing-work",
          requestedAt: "2026-10-01T10:07:00+05:30"
        },
        policy,
        existingWorkItems: [
          {
            ...completedUnknown.workItem,
            identityReference: "forged-identity"
          }
        ]
      }),
    /identityReference does not match/
  );

  assertTypeError(
    () =>
      scheduler.completeProviderReconciliationWork({
        ...baseState,
        credentialBinding: credentialBinding({
          credentialBundleReference:
            "credential-bundle:upstox:broker-001:rotated"
        }),
        workItem: started.workItem,
        observation: {
          providerCode: "upstox",
          checkedAt: "2026-10-01T10:06:00+05:30",
          transportState: "transport_unknown"
        }
      }),
    /does not match the current durable reconciliation state/
  );

  assertTypeError(
    () =>
      scheduler.completeProviderReconciliationWork({
        ...baseState,
        credentialBinding: credentialBinding(),
        workItem: started.workItem,
        observation: {
          providerCode: "upstox",
          checkedAt: "2026-10-01T10:05:19+05:30",
          transportState: "transport_unknown"
        }
      }),
    /checkedAt cannot be earlier|observation\.checkedAt cannot be earlier/
  );

  const serializedAudit = JSON.stringify([
    scheduled.audit,
    started.audit,
    completedUnknown.audit,
    callbackScheduled.audit,
    exactCallbackDuplicate.audit,
    deferred.audit
  ]).toLowerCase();

  for (const forbidden of [
    "\"body\"",
    "\"authorization\"",
    "\"access-token\"",
    "\"api-key\"",
    "bearer actual-",
    "token actual-"
  ]) {
    assert(
      !serializedAudit.includes(forbidden),
      `Audit envelope leaked raw provider/credential material: ${forbidden}`
    );
  }

  assert(
    !serializedAudit.includes("credential-bundle:"),
    "Audit envelopes must not copy even opaque credential-bundle references."
  );

  console.log(
    "Provider reconciliation-work scheduler tests passed: exact callback idempotency, in-flight/recent-work coalescing, new-callback wakeups, explicit lifecycle timing, fail-closed durable revalidation and secret-free audit envelopes verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
