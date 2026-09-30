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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-provider-reconciliation-plan-"));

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
    `Provider reconciliation transport-plan compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const correlation = require(join(tempDir, "domain", "provider-correlation.js"));
  const transport = require(
    join(tempDir, "modules", "brokers", "reconciliation-transport-plan.js")
  );

  function reconciliation(providerCode, overrides = {}) {
    const base = {
      executionIntentId: "intent-reconcile-001",
      submissionAttemptId: "attempt-reconcile-001",
      brokerConnectionId: "broker-connection-001",
      providerCode,
      idempotencyReference:
        "nivedge-submission-v1:intent-reconcile-001:1:confirmation-001",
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
      submittedAt: "2026-09-30T10:04:30+05:30"
    };

    return {
      ...base,
      providerCorrelationReference:
        correlation.createProviderCorrelationReference({
          executionIntentId: base.executionIntentId,
          submissionAttemptId: base.submissionAttemptId,
          brokerConnectionId: base.brokerConnectionId,
          providerCode,
          idempotencyReference: base.idempotencyReference
        }),
      ...overrides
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

  const upstoxByCorrelation =
    transport.createProviderReconciliationTransportPlan({
      reconciliation: reconciliation("upstox"),
      credentialBinding: credentialBinding("upstox")
    });

  assert(
    upstoxByCorrelation.origin === "https://api.upstox.com" &&
      upstoxByCorrelation.path === "/v2/order/history" &&
      upstoxByCorrelation.query.tag ===
        upstoxByCorrelation.providerCorrelationReference &&
      upstoxByCorrelation.lookupStrategy ===
        "provider_correlation_reference" &&
      upstoxByCorrelation.requiresExactCorrelationFilter === true,
    "Upstox lost-order-id reconciliation must use exact tag-backed order history."
  );

  const upstoxByOrderId =
    transport.createProviderReconciliationTransportPlan({
      reconciliation: reconciliation("upstox", {
        providerOrderId: "240108010445130"
      }),
      credentialBinding: credentialBinding("upstox")
    });

  assert(
    upstoxByOrderId.path === "/v2/order/details" &&
      upstoxByOrderId.query.order_id === "240108010445130" &&
      upstoxByOrderId.lookupStrategy === "provider_order_id",
    "Upstox known provider order ID must use direct order details."
  );

  const zerodhaByCorrelation =
    transport.createProviderReconciliationTransportPlan({
      reconciliation: reconciliation("zerodha_kite"),
      credentialBinding: credentialBinding("zerodha_kite")
    });

  assert(
    zerodhaByCorrelation.origin === "https://api.kite.trade" &&
      zerodhaByCorrelation.path === "/orders" &&
      zerodhaByCorrelation.lookupStrategy ===
        "daily_orderbook_exact_tag_scan" &&
      zerodhaByCorrelation.requiresExactCorrelationFilter === true &&
      zerodhaByCorrelation.nonSecretHeaders["X-Kite-Version"] === "3",
    "Zerodha lost-order-id reconciliation must scan the daily order book and require exact Nivedge tag filtering."
  );

  const zerodhaByOrderId =
    transport.createProviderReconciliationTransportPlan({
      reconciliation: reconciliation("zerodha_kite", {
        providerOrderId: "171229000724687"
      }),
      credentialBinding: credentialBinding("zerodha_kite")
    });

  assert(
    zerodhaByOrderId.path === "/orders/171229000724687" &&
      zerodhaByOrderId.lookupStrategy === "provider_order_id",
    "Zerodha known provider order ID must use direct order history."
  );

  const dhanByCorrelation =
    transport.createProviderReconciliationTransportPlan({
      reconciliation: reconciliation("dhanhq_partner"),
      credentialBinding: credentialBinding("dhanhq_partner")
    });

  assert(
    dhanByCorrelation.origin === "https://api.dhan.co" &&
      dhanByCorrelation.path ===
        `/v2/orders/external/${dhanByCorrelation.providerCorrelationReference}` &&
      dhanByCorrelation.lookupStrategy ===
        "provider_correlation_reference" &&
      dhanByCorrelation.requiresExactCorrelationFilter === false,
    "Dhan lost-order-id reconciliation must use its direct correlation-ID lookup."
  );

  const dhanByOrderId =
    transport.createProviderReconciliationTransportPlan({
      reconciliation: reconciliation("dhanhq_partner", {
        providerOrderId: "112111182198"
      }),
      credentialBinding: credentialBinding("dhanhq_partner")
    });

  assert(
    dhanByOrderId.path === "/v2/orders/112111182198" &&
      dhanByOrderId.lookupStrategy === "provider_order_id",
    "Dhan known provider order ID must use direct order status."
  );

  for (const plan of [
    upstoxByCorrelation,
    upstoxByOrderId,
    zerodhaByCorrelation,
    zerodhaByOrderId,
    dhanByCorrelation,
    dhanByOrderId
  ]) {
    assert(
      plan.automaticResubmissionAllowed === false &&
        plan.retryDisposition === "reconcile_before_resubmit",
      `${plan.providerCode} reconciliation must never authorize blind resubmission.`
    );

    const serialized = JSON.stringify(plan).toLowerCase();
    for (const forbidden of [
      "\"authorization\"",
      "\"access-token\"",
      "\"api-key\"",
      "bearer actual-",
      "token actual-"
    ]) {
      assert(
        !serialized.includes(forbidden),
        `${plan.providerCode} reconciliation plan leaked credential material/header: ${forbidden}`
      );
    }
  }

  const upstoxAgain =
    transport.createProviderReconciliationTransportPlan({
      reconciliation: reconciliation("upstox"),
      credentialBinding: credentialBinding("upstox")
    });
  assert(
    upstoxAgain.reconciliationPlanReference ===
      upstoxByCorrelation.reconciliationPlanReference,
    "Equivalent reconciliation inputs must yield the same deterministic plan reference."
  );

  assertTypeError(
    () =>
      transport.createProviderReconciliationTransportPlan({
        reconciliation: reconciliation("upstox"),
        credentialBinding: credentialBinding("zerodha_kite")
      }),
    /Credential binding provider does not match/
  );

  assertTypeError(
    () =>
      transport.createProviderReconciliationTransportPlan({
        reconciliation: reconciliation("upstox"),
        credentialBinding: credentialBinding("upstox", {
          brokerConnectionId: "broker-connection-other"
        })
      }),
    /does not match reconciliation\.brokerConnectionId/
  );

  assertTypeError(
    () =>
      transport.createProviderReconciliationTransportPlan({
        reconciliation: reconciliation("upstox", {
          providerCorrelationReference: "not-canonical"
        }),
        credentialBinding: credentialBinding("upstox")
      }),
    /canonical NV \+ 18 uppercase hex/
  );

  assertTypeError(
    () =>
      transport.createProviderReconciliationTransportPlan({
        reconciliation: reconciliation("future_broker"),
        credentialBinding: credentialBinding("upstox")
      }),
    /not a supported broker provider/
  );

  console.log(
    "Provider reconciliation transport-plan tests passed: direct order-ID lookups, correlation fallbacks, exact-tag requirements, credential binding and reconcile-before-resubmit semantics verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
