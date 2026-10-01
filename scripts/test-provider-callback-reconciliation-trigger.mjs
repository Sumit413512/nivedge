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
  join(tmpdir(), "nivedge-provider-callback-trigger-")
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
      "src/modules/brokers/provider-policy.ts",
      "src/modules/brokers/reconciliation-trigger-normalizer.ts",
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
    `Provider callback trigger compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const correlation = require(
    join(tempDir, "domain", "provider-correlation.js")
  );
  const normalizer = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-trigger-normalizer.js"
    )
  );

  const receivedAt = "2026-10-01T13:15:00+05:30";

  function correlationReference(providerCode) {
    return correlation.createProviderCorrelationReference({
      executionIntentId: "intent-callback-001",
      submissionAttemptId: "attempt-callback-001",
      brokerConnectionId: "broker-connection-001",
      providerCode,
      idempotencyReference:
        "nivedge-submission-v1:intent-callback-001:1:confirmation-001"
    });
  }

  function normalize(providerCode, body, at = receivedAt) {
    return normalizer.normalizeProviderCallbackToReconciliationTrigger({
      providerCode,
      receivedAt: at,
      body
    });
  }

  const upstoxCorrelation = correlationReference("upstox");
  const upstoxBody = {
    update_type: "order",
    order_id: "240221025997024",
    tag: upstoxCorrelation,
    status: "complete",
    quantity: 10,
    filled_quantity: 10,
    order_timestamp: "not-used-for-chronology"
  };

  const upstox = normalize("upstox", upstoxBody);
  assert(
    upstox.disposition === "reconcile",
    "A valid Upstox order callback must produce a reconciliation trigger."
  );
  assert(
    upstox.trigger.providerOrderId === "240221025997024" &&
      upstox.trigger.providerCorrelationReference === upstoxCorrelation &&
      upstox.trigger.providerStatus === "complete",
    "Upstox trigger must preserve exact candidate order/correlation/status identity."
  );
  assert(
    upstox.trigger.authenticityDisposition ===
      "unverified_reconciliation_hint",
    "Upstox callbacks must remain unverified reconciliation hints."
  );
  assert(
    upstox.trigger.authoritativeExecutionEvidence === false &&
      upstox.trigger.requiresAuthoritativeReconciliation === true &&
      upstox.trigger.requiresLocalSubmissionBinding === true &&
      upstox.trigger.automaticResubmissionAllowed === false,
    "Even a callback claiming a full fill must remain reconciliation-only."
  );

  const reorderedUpstox = normalize("upstox", {
    filled_quantity: 10,
    order_timestamp: "not-used-for-chronology",
    quantity: 10,
    status: "complete",
    tag: upstoxCorrelation,
    order_id: "240221025997024",
    update_type: "order"
  });

  assert(
    reorderedUpstox.disposition === "reconcile" &&
      reorderedUpstox.trigger.payloadFingerprint ===
        upstox.trigger.payloadFingerprint &&
      reorderedUpstox.trigger.triggerReference ===
        upstox.trigger.triggerReference,
    "Callback fingerprinting must be stable across JSON object key order."
  );

  const changedFill = normalize("upstox", {
    ...upstoxBody,
    filled_quantity: 9
  });
  assert(
    changedFill.disposition === "reconcile" &&
      changedFill.trigger.payloadFingerprint !==
        upstox.trigger.payloadFingerprint,
    "Material callback payload changes must produce a different best-effort deduplication fingerprint."
  );

  const upstoxGtt = normalize("upstox", {
    update_type: "gtt_order",
    gtt_order_id: "GTT-123"
  });
  assert(
    upstoxGtt.disposition === "ignore" &&
      upstoxGtt.reason === "unsupported_event_type",
    "Non-order Upstox callback types must not enter execution reconciliation."
  );

  const upstoxMissingOrder = normalize("upstox", {
    update_type: "order",
    status: "open"
  });
  assert(
    upstoxMissingOrder.disposition === "ignore" &&
      upstoxMissingOrder.reason === "malformed_payload",
    "Upstox callbacks without provider order identity must fail closed."
  );

  const nonNivedgeTag = normalize("upstox", {
    update_type: "order",
    order_id: "240221025997025",
    tag: "EXTERNAL-ORDER",
    status: "open"
  });
  assert(
    nonNivedgeTag.disposition === "reconcile" &&
      nonNivedgeTag.trigger.providerCorrelationReference === undefined,
    "Non-Nivedge tags must never be promoted into canonical Nivedge correlation evidence."
  );

  const zerodhaCorrelation = correlationReference("zerodha_kite");
  const zerodhaChecksum = "a".repeat(64);
  const zerodha = normalize("zerodha_kite", {
    order_id: "220303000308932",
    tag: zerodhaCorrelation,
    status: "COMPLETE",
    checksum: zerodhaChecksum,
    quantity: 10,
    filled_quantity: 10,
    order_timestamp: "2022-03-03 09:24:25"
  });

  assert(
    zerodha.disposition === "reconcile" &&
      zerodha.trigger.authenticityDisposition ===
        "checksum_claim_present_verification_required",
    "A syntactically present Zerodha checksum must still be marked verification-required."
  );
  assert(
    zerodha.trigger.authoritativeExecutionEvidence === false &&
      zerodha.trigger.requiresAuthoritativeReconciliation === true,
    "Zerodha checksum presence alone must never promote callback fill claims to execution truth."
  );

  const zerodhaMissingChecksum = normalize("zerodha_kite", {
    order_id: "220303000308933",
    tag: zerodhaCorrelation,
    status: "UPDATE",
    filled_quantity: 4
  });
  assert(
    zerodhaMissingChecksum.disposition === "reconcile" &&
      zerodhaMissingChecksum.trigger.authenticityDisposition ===
        "checksum_claim_missing_or_malformed",
    "Missing/malformed Zerodha checksum evidence may trigger reconciliation but cannot be treated as authenticated."
  );

  const zerodhaBadChecksum = normalize("zerodha_kite", {
    order_id: "220303000308934",
    status: "REJECTED",
    checksum: "not-a-checksum"
  });
  assert(
    zerodhaBadChecksum.disposition === "reconcile" &&
      zerodhaBadChecksum.trigger.authenticityDisposition ===
        "checksum_claim_missing_or_malformed",
    "Malformed Zerodha checksum claims must remain untrusted reconciliation triggers."
  );

  const dhanCorrelation = correlationReference("dhanhq_partner");
  const dhan = normalize("dhanhq_partner", {
    dhanClientId: "1000000003",
    orderId: "112111182198",
    correlationId: dhanCorrelation,
    orderStatus: "TRADED",
    quantity: 10,
    filled_qty: 10,
    updateTime: "provider-local-clock-is-opaque"
  });

  assert(
    dhan.disposition === "reconcile" &&
      dhan.trigger.providerOrderId === "112111182198" &&
      dhan.trigger.providerCorrelationReference === dhanCorrelation &&
      dhan.trigger.providerStatus === "TRADED",
    "Dhan postback must preserve candidate provider identity without interpreting it as final state."
  );
  assert(
    dhan.trigger.authenticityDisposition ===
      "unverified_reconciliation_hint" &&
      dhan.trigger.authoritativeExecutionEvidence === false &&
      dhan.trigger.automaticResubmissionAllowed === false,
    "Dhan postbacks must remain reconciliation-only even when they claim TRADED/full quantity."
  );

  const dhanMissingOrder = normalize("dhanhq_partner", {
    correlationId: dhanCorrelation,
    orderStatus: "PENDING"
  });
  assert(
    dhanMissingOrder.disposition === "ignore" &&
      dhanMissingOrder.reason === "malformed_payload",
    "Dhan callbacks without provider order identity must fail closed."
  );

  const nullBody = normalize("dhanhq_partner", null);
  assert(
    nullBody.disposition === "ignore" &&
      nullBody.reason === "malformed_payload",
    "Non-object callback bodies must fail closed."
  );

  const cyclic = { orderId: "112111182199" };
  cyclic.self = cyclic;
  const cyclicBody = normalize("dhanhq_partner", cyclic);
  assert(
    cyclicBody.disposition === "ignore" &&
      cyclicBody.reason === "malformed_payload",
    "Non-JSON/cyclic callback bodies must fail closed rather than producing unstable fingerprints."
  );

  assertTypeError(
    () => normalize("upstox", upstoxBody, "not-a-time"),
    /receivedAt/
  );

  assertTypeError(
    () =>
      normalizer.normalizeProviderCallbackToReconciliationTrigger({
        providerCode: "unsupported-provider",
        receivedAt,
        body: upstoxBody
      }),
    /providerCode is not a supported broker provider/
  );

  console.log(
    "Provider callback reconciliation-trigger tests passed: callbacks remain reconciliation-only, exact order/correlation extraction is fail-closed, Zerodha checksum claims remain verification-required, provider timestamps are chronology-neutral, and payload fingerprints are stable for best-effort deduplication."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
