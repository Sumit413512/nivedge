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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-provider-order-encoder-"));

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
      "src/domain/execution-submission.ts",
      "src/domain/validation.ts",
      "src/modules/brokers/provider-policy.ts",
      "src/modules/brokers/order-encoder.ts",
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
    `Provider order encoder test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const encoder = require(join(tempDir, "modules", "brokers", "order-encoder.js"));

  function command(providerCode, overrides = {}) {
    const baseMarketCode =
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
    const providerProductCode =
      providerCode === "upstox"
        ? "D"
        : providerCode === "zerodha_kite"
          ? "CNC"
          : "CNC";

    return {
      executionIntentId: "intent-001",
      submissionAttemptId: "attempt-001",
      idempotencyReference: "nivedge-submission-v1:intent-001:1:confirmation-001",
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
      providerReadinessEnvironmentEvidenceReference: `provider-env:${providerCode}:v1`,
      providerReadinessStaticIpRequiredForOrderMutation: true,
      providerReadinessStaticIpEvidenceReference: `provider-ip:${providerCode}:v1`,
      providerReadinessOutboundStaticIp: "203.0.113.10",
      providerReadinessMatchedRegisteredStaticIp: "203.0.113.10",
      providerCompatibilityPolicyReference: `provider-order-compatibility:${providerCode}:2026-09-30`,
      providerCompatibilityReference: `nivedge-provider-order-v2:intent-001:1:${providerCode}`,
      providerInstrumentReference,
      ...(baseMarketCode === undefined ? {} : { providerMarketCode: baseMarketCode }),
      providerOrderTypeCode:
        providerCode === "dhanhq_partner" ? "LIMIT" : "LIMIT",
      providerProductCode,
      providerValidityCode: "DAY",
      providerInstrumentEvidenceReference: `instrument-master:${providerCode}:v1`,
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

  const upstox = encoder.encodeProviderOrderRequest(command("upstox"), {
    providerCode: "upstox"
  });
  assert(
    upstox.path === "/v3/order/place" &&
      upstox.contentType === "application/json" &&
      upstox.body.instrument_token === "NSE_EQ|INE009A01021" &&
      upstox.body.transaction_type === "BUY" &&
      upstox.body.product === "D" &&
      upstox.body.order_type === "LIMIT" &&
      upstox.body.validity === "DAY" &&
      upstox.body.price === 1500 &&
      upstox.body.trigger_price === 0 &&
      upstox.body.disclosed_quantity === 0,
    "Upstox limit order must encode exact reviewed V3 fields."
  );

  const upstoxStop = encoder.encodeProviderOrderRequest(
    command("upstox", {
      providerOrderTypeCode: "SL",
      order: {
        ...command("upstox").order,
        orderType: "stop_limit",
        limitPrice: 1499.95,
        triggerPrice: 1500
      }
    }),
    { providerCode: "upstox" }
  );
  assert(
    upstoxStop.body.order_type === "SL" &&
      upstoxStop.body.price === 1499.95 &&
      upstoxStop.body.trigger_price === 1500,
    "Upstox stop-limit order must retain explicit limit and trigger prices."
  );

  const zerodha = encoder.encodeProviderOrderRequest(
    command("zerodha_kite"),
    { providerCode: "zerodha_kite" }
  );
  assert(
    zerodha.path === "/orders/regular" &&
      zerodha.contentType === "application/x-www-form-urlencoded" &&
      zerodha.body.tradingsymbol === "INFY" &&
      zerodha.body.exchange === "NSE" &&
      zerodha.body.transaction_type === "BUY" &&
      zerodha.body.product === "CNC" &&
      zerodha.body.order_type === "LIMIT" &&
      zerodha.body.validity === "DAY" &&
      zerodha.body.price === 1500 &&
      zerodha.body.trigger_price === undefined,
    "Zerodha regular limit order must encode exact documented fields."
  );

  const zerodhaStop = encoder.encodeProviderOrderRequest(
    command("zerodha_kite", {
      providerOrderTypeCode: "SL",
      order: {
        ...command("zerodha_kite").order,
        side: "sell",
        orderType: "stop_limit",
        limitPrice: 1499.95,
        triggerPrice: 1500
      }
    }),
    { providerCode: "zerodha_kite" }
  );
  assert(
    zerodhaStop.body.transaction_type === "SELL" &&
      zerodhaStop.body.order_type === "SL" &&
      zerodhaStop.body.trigger_price === 1500,
    "Zerodha stop-limit order must retain side and trigger semantics."
  );

  const dhan = encoder.encodeProviderOrderRequest(
    command("dhanhq_partner"),
    {
      providerCode: "dhanhq_partner",
      dhanClientId: "1000000003",
      correlationId: "nivedge_attempt_001"
    }
  );
  assert(
    dhan.path === "/v2/orders" &&
      dhan.contentType === "application/json" &&
      dhan.body.dhanClientId === "1000000003" &&
      dhan.body.correlationId === "nivedge_attempt_001" &&
      dhan.body.exchangeSegment === "NSE_EQ" &&
      dhan.body.securityId === "11536" &&
      dhan.body.transactionType === "BUY" &&
      dhan.body.productType === "CNC" &&
      dhan.body.orderType === "LIMIT" &&
      dhan.body.validity === "DAY" &&
      dhan.body.quantity === 10 &&
      dhan.body.disclosedQuantity === 0 &&
      dhan.body.price === 1500 &&
      dhan.body.triggerPrice === 0 &&
      dhan.body.afterMarketOrder === false,
    "Dhan limit order must encode exact reviewed V2 fields and explicit client context."
  );

  assertTypeError(
    () =>
      encoder.encodeProviderOrderRequest(command("upstox"), {
        providerCode: "zerodha_kite"
      }),
    /does not match command\.providerCode/
  );

  assertTypeError(
    () =>
      encoder.encodeProviderOrderRequest(
        command("zerodha_kite", { providerMarketCode: undefined }),
        { providerCode: "zerodha_kite" }
      ),
    /command\.providerMarketCode is required/
  );

  assertTypeError(
    () =>
      encoder.encodeProviderOrderRequest(
        command("dhanhq_partner"),
        {
          providerCode: "dhanhq_partner",
          dhanClientId: "   "
        }
      ),
    /context\.dhanClientId is required/
  );

  assertTypeError(
    () =>
      encoder.encodeProviderOrderRequest(
        command("dhanhq_partner"),
        {
          providerCode: "dhanhq_partner",
          dhanClientId: "1000000003",
          correlationId: "this-correlation-id-is-longer-than-thirty"
        }
      ),
    /at most 30 characters/
  );

  assertTypeError(
    () =>
      encoder.encodeProviderOrderRequest(
        command("dhanhq_partner"),
        {
          providerCode: "dhanhq_partner",
          dhanClientId: "1000000003",
          correlationId: "bad correlation!"
        }
      ),
    /only letters, numbers, underscore or hyphen/
  );

  assertTypeError(
    () =>
      encoder.encodeProviderOrderRequest(
        command("upstox", {
          providerQuantityStep: 3
        }),
        { providerCode: "upstox" }
      ),
    /not aligned to command\.providerQuantityStep/
  );

  assertTypeError(
    () =>
      encoder.encodeProviderOrderRequest(
        command("upstox", {
          providerOrderTypeCode: "MARKET",
          order: {
            ...command("upstox").order,
            orderType: "market",
            limitPrice: undefined
          }
        }),
        { providerCode: "upstox" }
      ),
    /only limit and stop_limit orders/
  );

  assertTypeError(
    () =>
      encoder.encodeProviderOrderRequest(
        command("zerodha_kite", {
          providerInstrumentReference: "   "
        }),
        { providerCode: "zerodha_kite" }
      ),
    /command\.providerInstrumentReference is required/
  );

  console.log(
    "Provider order encoder tests passed: Upstox V3, Zerodha regular and Dhan V2 payloads, explicit server context, tamper rejection and market-order fail-closed behavior verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
