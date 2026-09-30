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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-provider-transport-plan-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/broker.ts",
      "src/domain/execution.ts",
      "src/domain/execution-controls.ts",
      "src/domain/execution-pretrade.ts",
      "src/domain/provider-execution-readiness.ts",
      "src/domain/provider-order-compatibility.ts",
      "src/domain/provider-correlation.ts",
      "src/domain/execution-submission.ts",
      "src/domain/validation.ts",
      "src/modules/brokers/provider-policy.ts",
      "src/modules/brokers/order-encoder.ts",
      "src/modules/brokers/submission-transport-plan.ts",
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
    `Provider submission transport-plan compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const transport = require(
    join(tempDir, "modules", "brokers", "submission-transport-plan.js")
  );

  function command(providerCode, overrides = {}) {
    const providerMarketCode =
      providerCode === "upstox"
        ? undefined
        : providerCode === "zerodha_kite"
          ? "NSE"
          : "NSE_EQ";

    const providerInstrumentReference =
      providerCode === "upstox"
        ? "NSE_EQ|INE009A01021"
        : providerCode === "zerodha_kite"
          ? "INFY"
          : "11536";

    return {
      executionIntentId: "intent-transport-001",
      submissionAttemptId: "attempt-transport-001",
      brokerConnectionId: "broker-connection-001",
      idempotencyReference:
        "nivedge-submission-v1:intent-transport-001:1:confirmation-001",
      providerCode,
      controlReferences: [
        "control:global",
        "control:provider",
        "control:account",
        "control:opportunity"
      ],
      preTradePolicyReference: "pretrade-policy:v1",
      preTradeEvidenceReferences: [
        "opportunity:v1",
        "market-reference:v1",
        "risk-ack:v1"
      ],
      brokerConnectionLastSuccessfulSyncAt: "2026-09-30T10:04:20+05:30",
      maxBrokerConnectionSyncAgeSeconds: 30,
      providerReadinessPolicyReference: `provider-ready:${providerCode}:v1`,
      providerReadinessEnvironmentEvidenceReference:
        `provider-env:${providerCode}:v1`,
      providerReadinessStaticIpRequiredForOrderMutation: true,
      providerReadinessStaticIpEvidenceReference:
        `provider-ip:${providerCode}:v1`,
      providerReadinessOutboundStaticIp: "203.0.113.10",
      providerReadinessMatchedRegisteredStaticIp: "203.0.113.10",
      providerCompatibilityPolicyReference:
        `provider-order-compatibility:${providerCode}:2026-09-30`,
      providerCompatibilityReference:
        `nivedge-provider-order-v2:intent-transport-001:1:${providerCode}`,
      providerInstrumentReference,
      ...(providerMarketCode === undefined ? {} : { providerMarketCode }),
      providerOrderTypeCode: "LIMIT",
      providerProductCode: providerCode === "upstox" ? "D" : "CNC",
      providerValidityCode: "DAY",
      providerInstrumentEvidenceReference:
        `instrument-master:${providerCode}:v1`,
      providerInstrumentEvidenceObservedAt: "2026-09-30T10:04:00+05:30",
      providerInstrumentEvidenceValidUntil: "2026-09-30T10:10:00+05:30",
      providerQuantityStep: 1,
      providerTickSize: 0.05,
      referencePrice: 1500,
      estimatedNotional: 15000,
      order: {
        instrument: {
          market: "NSE",
          symbol: "INFY",
          instrumentId: "canonical-INFY",
          brokerInstrumentId: providerInstrumentReference
        },
        side: "buy",
        quantity: 10,
        orderType: "limit",
        productType: "delivery",
        validity: "day",
        limitPrice: 1500
      },
      ...overrides
    };
  }

  function credentialBinding(providerCode, overrides = {}) {
    return {
      providerCode,
      brokerConnectionId: "broker-connection-001",
      credentialBundleReference: `credential-bundle:${providerCode}:connection-001`,
      ...overrides
    };
  }

  const upstox = transport.createProviderSubmissionTransportPlan({
    command: command("upstox"),
    encodingContext: { providerCode: "upstox" },
    credentialBinding: credentialBinding("upstox")
  });

  assert(
    upstox.origin === "https://api-hft.upstox.com" &&
      upstox.method === "POST" &&
      upstox.path === "/v3/order/place" &&
      upstox.contentType === "application/json" &&
      upstox.nonSecretHeaders.Accept === "application/json" &&
      upstox.authBinding.kind === "upstox_bearer_session",
    "Upstox transport plan must bind the reviewed V3 origin/path/header/auth shape."
  );

  assert(
    upstox.brokerConnectionId === "broker-connection-001" &&
      upstox.request.body.instrument_token === "NSE_EQ|INE009A01021",
    "Upstox transport plan must retain the exact broker connection and encoded order."
  );

  const zerodha = transport.createProviderSubmissionTransportPlan({
    command: command("zerodha_kite"),
    encodingContext: { providerCode: "zerodha_kite" },
    credentialBinding: credentialBinding("zerodha_kite")
  });

  assert(
    zerodha.origin === "https://api.kite.trade" &&
      zerodha.path === "/orders/regular" &&
      zerodha.contentType === "application/x-www-form-urlencoded" &&
      zerodha.nonSecretHeaders["X-Kite-Version"] === "3" &&
      zerodha.authBinding.kind === "zerodha_kite_session",
    "Zerodha transport plan must bind the reviewed Kite origin/version/auth shape."
  );

  const dhan = transport.createProviderSubmissionTransportPlan({
    command: command("dhanhq_partner"),
    encodingContext: {
      providerCode: "dhanhq_partner",
      dhanClientId: "1000000003"
    },
    credentialBinding: credentialBinding("dhanhq_partner")
  });

  assert(
    dhan.origin === "https://api.dhan.co" &&
      dhan.path === "/v2/orders" &&
      dhan.contentType === "application/json" &&
      Object.keys(dhan.nonSecretHeaders).length === 0 &&
      dhan.authBinding.kind === "dhan_session" &&
      /^NV[A-F0-9]{18}$/.test(dhan.request.body.correlationId),
    "Dhan transport plan must bind the reviewed V2 origin/auth shape and deterministic Nivedge correlation identity."
  );

  for (const plan of [upstox, zerodha, dhan]) {
    assert(
      plan.automaticRetryAllowed === false &&
        plan.retryDisposition === "reconcile_before_resubmit",
      `${plan.providerCode} transport plan must prohibit automatic resubmission.`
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
        `${plan.providerCode} transport plan leaked credential material/header: ${forbidden}`
      );
    }
  }

  const upstoxAgain = transport.createProviderSubmissionTransportPlan({
    command: command("upstox"),
    encodingContext: { providerCode: "upstox" },
    credentialBinding: credentialBinding("upstox")
  });
  assert(
    upstoxAgain.transportPlanReference === upstox.transportPlanReference,
    "Equivalent submission inputs must yield the same deterministic transport-plan reference."
  );
  assert(
    !upstox.transportPlanReference.includes("credential-bundle"),
    "Transport-plan reference must not encode the credential-bundle reference."
  );

  const policy = transport.getProviderSubmissionTransportPolicy("upstox");
  assert(Object.isFrozen(policy), "Provider transport policy must be runtime frozen.");
  assert(
    Object.isFrozen(policy.nonSecretHeaders),
    "Provider transport non-secret headers must be runtime frozen."
  );

  assertTypeError(
    () =>
      transport.createProviderSubmissionTransportPlan({
        command: command("upstox"),
        encodingContext: { providerCode: "upstox" },
        credentialBinding: credentialBinding("zerodha_kite")
      }),
    /Credential binding provider does not match/
  );

  assertTypeError(
    () =>
      transport.createProviderSubmissionTransportPlan({
        command: command("upstox"),
        encodingContext: { providerCode: "upstox" },
        credentialBinding: credentialBinding("upstox", {
          brokerConnectionId: "broker-connection-other"
        })
      }),
    /does not match command\.brokerConnectionId/
  );

  assertTypeError(
    () =>
      transport.createProviderSubmissionTransportPlan({
        command: command("upstox"),
        encodingContext: { providerCode: "upstox" },
        credentialBinding: credentialBinding("upstox", {
          credentialBundleReference: "   "
        })
      }),
    /credentialBinding\.credentialBundleReference is required/
  );

  assertTypeError(
    () =>
      transport.createProviderSubmissionTransportPlan({
        command: command("upstox"),
        encodingContext: { providerCode: "zerodha_kite" },
        credentialBinding: credentialBinding("upstox")
      }),
    /encoding context does not match/
  );

  assertTypeError(
    () =>
      transport.createProviderSubmissionTransportPlan({
        command: command("future_broker"),
        encodingContext: { providerCode: "upstox" },
        credentialBinding: credentialBinding("upstox")
      }),
    /not a supported broker provider/
  );

  console.log(
    "Provider submission transport-plan tests passed: reviewed origins/auth shapes, exact broker-connection credential binding, deterministic planning, no secret headers and reconcile-before-resubmit policy verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
