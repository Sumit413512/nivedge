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
  join(tmpdir(), "nivedge-callback-reconciliation-plan-")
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
      "src/domain/execution.ts",
      "src/domain/execution-controls.ts",
      "src/domain/execution-pretrade.ts",
      "src/domain/provider-execution-readiness.ts",
      "src/domain/provider-order-compatibility.ts",
      "src/domain/execution-submission.ts",
      "src/domain/broker.ts",
      "src/modules/brokers/provider-policy.ts",
      "src/modules/brokers/order-encoder.ts",
      "src/modules/brokers/submission-transport-plan.ts",
      "src/modules/brokers/reconciliation-transport-plan.ts",
      "src/modules/brokers/reconciliation-trigger-normalizer.ts",
      "src/modules/brokers/callback-reconciliation-plan.ts",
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
    `Callback reconciliation-plan compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const correlation = require(
    join(tempDir, "domain", "provider-correlation.js")
  );
  const triggerNormalizer = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-trigger-normalizer.js"
    )
  );
  const planner = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "callback-reconciliation-plan.js"
    )
  );

  function reconciliation(providerCode, overrides = {}) {
    const base = {
      executionIntentId: "intent-callback-plan-001",
      submissionAttemptId: "attempt-callback-plan-001",
      brokerConnectionId: "broker-connection-001",
      providerCode,
      idempotencyReference:
        "nivedge-submission-v1:intent-callback-plan-001:1:confirmation-001",
      order: {
        instrument: {
          market: "NSE",
          symbol: "INFY",
          instrumentId: "canonical-INFY"
        },
        side: "buy",
        quantity: 10,
        orderType: "limit",
        productType: "delivery",
        validity: "day",
        limitPrice: 1500
      },
      submittedAt: "2026-10-01T13:00:00+05:30"
    };

    const merged = {
      ...base,
      ...overrides
    };

    return {
      ...merged,
      providerCorrelationReference:
        overrides.providerCorrelationReference ??
        correlation.createProviderCorrelationReference({
          executionIntentId: merged.executionIntentId,
          submissionAttemptId: merged.submissionAttemptId,
          brokerConnectionId: merged.brokerConnectionId,
          providerCode,
          idempotencyReference: merged.idempotencyReference
        })
    };
  }

  function credentialBinding(providerCode, overrides = {}) {
    return {
      providerCode,
      brokerConnectionId: "broker-connection-001",
      credentialBundleReference:
        `credential-bundle:${providerCode}:connection-001`,
      ...overrides
    };
  }

  function normalize(providerCode, body) {
    const result =
      triggerNormalizer.normalizeProviderCallbackToReconciliationTrigger({
        providerCode,
        receivedAt: "2026-10-01T13:15:00+05:30",
        body
      });

    assert(
      result.disposition === "reconcile",
      `Expected ${providerCode} callback to normalize into reconciliation trigger.`
    );

    return result.trigger;
  }

  const upstoxReconciliation = reconciliation("upstox");
  const upstoxTrigger = normalize("upstox", {
    update_type: "order",
    order_id: "240221025997024",
    tag: upstoxReconciliation.providerCorrelationReference,
    status: "complete",
    filled_quantity: 10
  });

  const correlationBoundPlan =
    planner.createProviderCallbackReconciliationPlan({
      trigger: upstoxTrigger,
      reconciliation: upstoxReconciliation,
      credentialBinding: credentialBinding("upstox")
    });

  assert(
    correlationBoundPlan.disposition === "plan",
    "Exact callback correlation should allow a reconciliation plan when the durable attempt lost its provider order ID."
  );
  assert(
    correlationBoundPlan.providerOrderIdSource ===
      "correlation_bound_callback_candidate",
    "Callback order identity must remain labelled as a correlation-bound candidate."
  );
  assert(
    correlationBoundPlan.plan.lookupStrategy === "provider_order_id" &&
      correlationBoundPlan.plan.providerOrderId === "240221025997024",
    "A correlation-bound callback candidate may narrow the authoritative reconciliation lookup to the exact provider order ID."
  );
  assert(
    correlationBoundPlan.callbackProviderStatus === "complete",
    "Callback status may be retained as non-authoritative wake-up context."
  );
  assert(
    correlationBoundPlan.plan.automaticResubmissionAllowed === false &&
      correlationBoundPlan.plan.retryDisposition ===
        "reconcile_before_resubmit",
    "Callback planning must never authorize blind resubmission."
  );

  const durableOrderReconciliation = reconciliation("upstox", {
    providerOrderId: "240221025997024"
  });
  const callbackWithoutTag = normalize("upstox", {
    update_type: "order",
    order_id: "240221025997024",
    status: "open"
  });
  const durableOrderPlan =
    planner.createProviderCallbackReconciliationPlan({
      trigger: callbackWithoutTag,
      reconciliation: durableOrderReconciliation,
      credentialBinding: credentialBinding("upstox")
    });

  assert(
    durableOrderPlan.disposition === "plan" &&
      durableOrderPlan.providerOrderIdSource ===
        "durable_submission_evidence",
    "A durable provider order ID may authorize direct reconciliation even when the callback has no canonical Nivedge correlation tag."
  );

  const insufficientBinding = planner.createProviderCallbackReconciliationPlan({
    trigger: normalize("upstox", {
      update_type: "order",
      order_id: "240221025997025",
      tag: "EXTERNAL-TAG",
      status: "open"
    }),
    reconciliation: upstoxReconciliation,
    credentialBinding: credentialBinding("upstox")
  });

  assert(
    insufficientBinding.disposition === "defer" &&
      insufficientBinding.reason === "insufficient_callback_binding",
    "A callback order ID without durable order identity or exact Nivedge correlation must defer rather than guess."
  );

  const otherCorrelation = reconciliation("upstox", {
    executionIntentId: "intent-other",
    submissionAttemptId: "attempt-other",
    idempotencyReference:
      "nivedge-submission-v1:intent-other:1:confirmation-other"
  }).providerCorrelationReference;

  const correlationMismatch =
    planner.createProviderCallbackReconciliationPlan({
      trigger: normalize("upstox", {
        update_type: "order",
        order_id: "240221025997026",
        tag: otherCorrelation,
        status: "open"
      }),
      reconciliation: upstoxReconciliation,
      credentialBinding: credentialBinding("upstox")
    });

  assert(
    correlationMismatch.disposition === "defer" &&
      correlationMismatch.reason === "provider_correlation_mismatch",
    "A callback carrying a different canonical Nivedge correlation must fail closed."
  );

  const orderIdMismatch = planner.createProviderCallbackReconciliationPlan({
    trigger: normalize("upstox", {
      update_type: "order",
      order_id: "different-provider-order",
      status: "open"
    }),
    reconciliation: durableOrderReconciliation,
    credentialBinding: credentialBinding("upstox")
  });

  assert(
    orderIdMismatch.disposition === "defer" &&
      orderIdMismatch.reason === "provider_order_id_mismatch",
    "A callback must not overwrite provider order identity already stored durably."
  );

  const dhanReconciliation = reconciliation("dhanhq_partner");
  const providerMismatch = planner.createProviderCallbackReconciliationPlan({
    trigger: upstoxTrigger,
    reconciliation: dhanReconciliation,
    credentialBinding: credentialBinding("dhanhq_partner")
  });

  assert(
    providerMismatch.disposition === "defer" &&
      providerMismatch.reason === "provider_mismatch",
    "A callback from one provider must never wake reconciliation for another provider."
  );

  assertTypeError(
    () =>
      planner.createProviderCallbackReconciliationPlan({
        trigger: {
          ...upstoxTrigger,
          authoritativeExecutionEvidence: true
        },
        reconciliation: upstoxReconciliation,
        credentialBinding: credentialBinding("upstox")
      }),
    /does not preserve reconciliation-only safety invariants/
  );

  assertTypeError(
    () =>
      planner.createProviderCallbackReconciliationPlan({
        trigger: upstoxTrigger,
        reconciliation: upstoxReconciliation,
        credentialBinding: credentialBinding("upstox", {
          brokerConnectionId: "other-connection"
        })
      }),
    /does not match reconciliation\.brokerConnectionId/
  );

  console.log(
    "Callback reconciliation-plan tests passed: durable identity wins, exact canonical correlation can bind a lost provider order ID only as a reconciliation candidate, mismatches defer fail-closed, and automatic resubmission remains forbidden."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
