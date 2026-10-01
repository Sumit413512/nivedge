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
  join(tmpdir(), "nivedge-reconciliation-cycle-")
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
    `Reconciliation-cycle compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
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
  const cycle = require(
    join(tempDir, "modules", "brokers", "reconciliation-cycle.js")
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
      id: "intent-cycle-001",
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
      id: "attempt-cycle-001",
      executionIntentId: intent.id,
      confirmationId: "confirmation-cycle-001",
      userId: intent.userId,
      brokerConnectionId: intent.brokerConnectionId,
      orderDraftVersion: intent.orderDraftVersion,
      idempotencyReference:
        "nivedge-submission-v1:intent-cycle-001:1:confirmation-cycle-001",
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

  function durableContext(state) {
    return submission.createExecutionSubmissionReconciliationContext(
      state.intent,
      state.attempt
    );
  }

  function callbackTrigger(state, bodyOverrides = {}) {
    const reconciliation = durableContext(state);
    const body = {
      update_type: "order",
      order_id: "provider-order-001",
      tag: reconciliation.providerCorrelationReference,
      status: "complete",
      ...bodyOverrides
    };

    for (const [key, value] of Object.entries(body)) {
      if (value === undefined) delete body[key];
    }

    const normalized =
      triggerNormalizer.normalizeProviderCallbackToReconciliationTrigger({
        providerCode: "upstox",
        receivedAt: "2026-10-01T10:05:30+05:30",
        body
      });

    assert(
      normalized.disposition === "reconcile",
      "Expected callback fixture to normalize into a reconciliation trigger."
    );

    return normalized.trigger;
  }

  const baseState = unknownState();

  const serverPreparation = cycle.prepareProviderReconciliationCycle({
    ...baseState,
    credentialBinding: credentialBinding()
  });

  assert(
    serverPreparation.disposition === "prepared",
    "Server-requested reconciliation should prepare from durable unknown state."
  );
  assert(
    serverPreparation.cycle.source === "server_requested" &&
      serverPreparation.cycle.authoritativeExecutionEvidence === false &&
      serverPreparation.cycle.automaticResubmissionAllowed === false,
    "Server-requested cycle must remain non-authoritative and non-resubmitting."
  );
  assert(
    serverPreparation.cycle.plan.lookupStrategy ===
      "provider_correlation_reference" &&
      serverPreparation.cycle.plan.providerOrderId === undefined,
    "Without durable provider order identity, server reconciliation must use the reviewed correlation fallback."
  );

  const serverFilled = cycle.applyProviderReconciliationCycleObservation({
    ...baseState,
    credentialBinding: credentialBinding(),
    cycle: serverPreparation.cycle,
    observation: {
      providerCode: "upstox",
      checkedAt: "2026-10-01T10:06:00+05:30",
      transportState: "response_received",
      httpStatus: 200,
      body: {
        status: "success",
        data: [
          {
            order_id: "provider-order-001",
            tag: serverPreparation.cycle.reconciliation
              .providerCorrelationReference,
            status: "complete",
            quantity: 10,
            filled_quantity: 10
          }
        ]
      }
    }
  });

  assert(
    serverFilled.outcome.resolution === "matched" &&
      serverFilled.outcome.normalizedStatus === "filled",
    "Authoritative provider fill evidence should normalize to matched filled."
  );
  assert(
    serverFilled.result.intent.status === "filled" &&
      serverFilled.result.attempt.providerOrderId === "provider-order-001",
    "Only the normalized matched outcome should advance durable execution state."
  );

  const callback = callbackTrigger(baseState);
  const callbackPreparation = cycle.prepareProviderReconciliationCycle({
    ...baseState,
    credentialBinding: credentialBinding(),
    callbackTrigger: callback
  });

  assert(
    callbackPreparation.disposition === "prepared",
    "Exactly correlated callback should prepare reconciliation."
  );
  assert(
    callbackPreparation.cycle.source === "provider_callback" &&
      callbackPreparation.cycle.providerOrderIdSource ===
        "correlation_bound_callback_candidate" &&
      callbackPreparation.cycle.plan.lookupStrategy === "provider_order_id" &&
      callbackPreparation.cycle.plan.providerOrderId ===
        "provider-order-001",
    "Callback order identity may only narrow lookup as a correlation-bound candidate."
  );
  assert(
    callbackPreparation.cycle.callbackProviderStatus === "complete" &&
      callbackPreparation.cycle.authoritativeExecutionEvidence === false,
    "Callback status must remain retained only as non-authoritative context."
  );

  const callbackTransportUnknown =
    cycle.applyProviderReconciliationCycleObservation({
      ...baseState,
      credentialBinding: credentialBinding(),
      cycle: callbackPreparation.cycle,
      observation: {
        providerCode: "upstox",
        checkedAt: "2026-10-01T10:06:00+05:30",
        transportState: "transport_unknown"
      }
    });

  assert(
    callbackTransportUnknown.outcome.resolution === "still_unknown" &&
      callbackTransportUnknown.result.intent.status ===
        "unknown_reconciling" &&
      callbackTransportUnknown.result.attempt.status ===
        "unknown_reconciling",
    "A callback claiming complete must not advance state when authoritative reconciliation transport is unknown."
  );

  const callbackAcknowledged =
    cycle.applyProviderReconciliationCycleObservation({
      ...baseState,
      credentialBinding: credentialBinding(),
      cycle: callbackPreparation.cycle,
      observation: {
        providerCode: "upstox",
        checkedAt: "2026-10-01T10:06:30+05:30",
        transportState: "response_received",
        httpStatus: 200,
        body: {
          status: "success",
          data: {
            order_id: "provider-order-001",
            tag: callbackPreparation.cycle.reconciliation
              .providerCorrelationReference,
            status: "open",
            quantity: 10,
            filled_quantity: 0
          }
        }
      }
    });

  assert(
    callbackAcknowledged.outcome.resolution === "matched" &&
      callbackAcknowledged.outcome.normalizedStatus ===
        "broker_acknowledged" &&
      callbackAcknowledged.result.intent.status === "broker_acknowledged",
    "Correlation-bound callback candidate must still require matching authoritative provider response before state advances."
  );

  const unboundCallback = callbackTrigger(baseState, {
    order_id: "provider-order-external",
    tag: "EXTERNAL-TAG"
  });
  const unboundPreparation = cycle.prepareProviderReconciliationCycle({
    ...baseState,
    credentialBinding: credentialBinding(),
    callbackTrigger: unboundCallback
  });

  assert(
    unboundPreparation.disposition === "defer" &&
      unboundPreparation.reason === "insufficient_callback_binding",
    "Callback identity without durable provider order ID or exact Nivedge correlation must defer."
  );

  const durableOrderState = unknownState({
    providerOrderId: "provider-order-durable"
  });
  const conflictingCallback = callbackTrigger(durableOrderState, {
    order_id: "provider-order-other",
    tag: undefined
  });
  const conflictingPreparation = cycle.prepareProviderReconciliationCycle({
    ...durableOrderState,
    credentialBinding: credentialBinding(),
    callbackTrigger: conflictingCallback
  });

  assert(
    conflictingPreparation.disposition === "defer" &&
      conflictingPreparation.reason === "provider_order_id_mismatch",
    "Callback provider order identity must never overwrite a different durable provider order ID."
  );

  assertTypeError(
    () =>
      cycle.applyProviderReconciliationCycleObservation({
        ...baseState,
        credentialBinding: credentialBinding(),
        cycle: {
          ...serverPreparation.cycle,
          cycleReference: "forged-cycle-reference"
        },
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
      cycle.applyProviderReconciliationCycleObservation({
        ...baseState,
        credentialBinding: credentialBinding(),
        cycle: {
          ...serverPreparation.cycle,
          automaticResubmissionAllowed: true
        },
        observation: {
          providerCode: "upstox",
          checkedAt: "2026-10-01T10:06:00+05:30",
          transportState: "transport_unknown"
        }
      }),
    /does not preserve reconciliation-only safety invariants/
  );

  assertTypeError(
    () =>
      cycle.applyProviderReconciliationCycleObservation({
        ...baseState,
        credentialBinding: credentialBinding({
          brokerConnectionId: "broker-other"
        }),
        cycle: serverPreparation.cycle,
        observation: {
          providerCode: "upstox",
          checkedAt: "2026-10-01T10:06:00+05:30",
          transportState: "transport_unknown"
        }
      }),
    /does not match reconciliation\.brokerConnectionId/
  );

  assertTypeError(
    () =>
      cycle.applyProviderReconciliationCycleObservation({
        ...baseState,
        credentialBinding: credentialBinding({
          credentialBundleReference:
            "credential-bundle:upstox:broker-001:rotated"
        }),
        cycle: serverPreparation.cycle,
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
      cycle.applyProviderReconciliationCycleObservation({
        ...baseState,
        credentialBinding: credentialBinding(),
        cycle: serverPreparation.cycle,
        observation: {
          providerCode: "zerodha_kite",
          checkedAt: "2026-10-01T10:06:00+05:30",
          transportState: "transport_unknown"
        }
      }),
    /provider does not match/
  );

  const firstUnknown = cycle.applyProviderReconciliationCycleObservation({
    ...baseState,
    credentialBinding: credentialBinding(),
    cycle: serverPreparation.cycle,
    observation: {
      providerCode: "upstox",
      checkedAt: "2026-10-01T10:07:00+05:30",
      transportState: "transport_unknown"
    }
  });

  assert(
    firstUnknown.result.attempt.lastReconciledAt ===
      "2026-10-01T10:07:00+05:30",
    "Reconciliation cycle must retain the domain's monotonic checkedAt evidence."
  );

  assertTypeError(
    () =>
      cycle.applyProviderReconciliationCycleObservation({
        intent: firstUnknown.result.intent,
        attempt: firstUnknown.result.attempt,
        credentialBinding: credentialBinding(),
        cycle: serverPreparation.cycle,
        observation: {
          providerCode: "upstox",
          checkedAt: "2026-10-01T10:06:59+05:30",
          transportState: "transport_unknown"
        }
      }),
    /checkedAt cannot be earlier than attempt\.lastReconciledAt/
  );

  const serialized = JSON.stringify(serverPreparation.cycle).toLowerCase();
  for (const forbidden of [
    "\"authorization\"",
    "\"access-token\"",
    "\"api-key\"",
    "bearer actual-",
    "token actual-"
  ]) {
    assert(
      !serialized.includes(forbidden),
      `Prepared cycle leaked credential material/header: ${forbidden}`
    );
  }

  console.log(
    "Provider reconciliation-cycle tests passed: server/callback preparation, durable revalidation, callback non-authority, exact identity binding, monotonic reconciliation and no-resubmission semantics verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
