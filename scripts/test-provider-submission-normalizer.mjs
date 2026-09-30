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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-provider-submission-normalizer-"));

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
      "src/modules/brokers/submission-normalizer.ts",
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
    `Provider submission normalizer compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const normalizer = require(
    join(tempDir, "modules", "brokers", "submission-normalizer.js")
  );

  const observedAt = "2026-09-30T10:00:00+05:30";

  const upstoxAck = normalizer.normalizeProviderSubmissionObservation({
    providerCode: "upstox",
    observedAt,
    transportState: "response_received",
    httpStatus: 200,
    providerRequestId: "req-upstox-1",
    body: {
      status: "success",
      data: {
        order_ids: ["1644490272000"]
      },
      metadata: {
        latency: 30
      }
    }
  });

  assert(
    upstoxAck.status === "broker_acknowledged" &&
      upstoxAck.providerOrderId === "1644490272000" &&
      upstoxAck.providerRequestId === "req-upstox-1" &&
      upstoxAck.acknowledgedAt === observedAt,
    "Upstox single-order success must normalize to broker_acknowledged."
  );

  const upstoxMultiple = normalizer.normalizeProviderSubmissionObservation({
    providerCode: "upstox",
    observedAt,
    transportState: "response_received",
    httpStatus: 200,
    body: {
      status: "success",
      data: {
        order_ids: ["1644490272000", "1644490272001"]
      }
    }
  });

  assert(
    upstoxMultiple.status === "unknown_reconciling" &&
      upstoxMultiple.providerOrderId === undefined,
    "Unexpected Upstox multi-order response must remain ambiguous."
  );

  const upstoxMalformed = normalizer.normalizeProviderSubmissionObservation({
    providerCode: "upstox",
    observedAt,
    transportState: "response_received",
    httpStatus: 200,
    body: {
      status: "success",
      data: {
        order_ids: ["   "]
      }
    }
  });

  assert(
    upstoxMalformed.status === "unknown_reconciling",
    "Malformed Upstox order identity must fail closed."
  );

  const zerodhaAck = normalizer.normalizeProviderSubmissionObservation({
    providerCode: "zerodha_kite",
    observedAt,
    transportState: "response_received",
    httpStatus: 200,
    body: {
      status: "success",
      data: {
        order_id: "151220000000000"
      }
    }
  });

  assert(
    zerodhaAck.status === "broker_acknowledged" &&
      zerodhaAck.providerOrderId === "151220000000000",
    "Zerodha placement success must normalize to broker_acknowledged."
  );

  const zerodhaMalformed = normalizer.normalizeProviderSubmissionObservation({
    providerCode: "zerodha_kite",
    observedAt,
    transportState: "response_received",
    httpStatus: 200,
    body: {
      status: "success",
      data: {}
    }
  });

  assert(
    zerodhaMalformed.status === "unknown_reconciling",
    "Zerodha success without order_id must remain ambiguous."
  );

  for (const status of ["TRANSIT", "PENDING", "CANCELLED", "PART_TRADED", "TRADED"]) {
    const outcome = normalizer.normalizeProviderSubmissionObservation({
      providerCode: "dhanhq_partner",
      observedAt,
      transportState: "response_received",
      httpStatus: 200,
      body: {
        orderId: "112111182198",
        orderStatus: status
      }
    });

    assert(
      outcome.status === "broker_acknowledged" &&
        outcome.providerOrderId === "112111182198",
      `Dhan ${status} placement response must establish broker acknowledgement only.`
    );
  }

  for (const status of ["REJECTED", "EXPIRED"]) {
    const outcome = normalizer.normalizeProviderSubmissionObservation({
      providerCode: "dhanhq_partner",
      observedAt,
      transportState: "response_received",
      httpStatus: 200,
      body: {
        orderId: "112111182198",
        orderStatus: status
      }
    });

    assert(
      outcome.status === "rejected" &&
        outcome.providerOrderId === "112111182198" &&
        outcome.rejectionReason === `Dhan order status ${status}.`,
      `Dhan ${status} must normalize to authoritative rejected.`
    );
  }

  const dhanUnknownStatus = normalizer.normalizeProviderSubmissionObservation({
    providerCode: "dhanhq_partner",
    observedAt,
    transportState: "response_received",
    httpStatus: 200,
    body: {
      orderId: "112111182198",
      orderStatus: "FUTURE_NEW_STATUS"
    }
  });

  assert(
    dhanUnknownStatus.status === "unknown_reconciling" &&
      dhanUnknownStatus.providerOrderId === "112111182198",
    "Unknown future Dhan status must retain order identity but stay ambiguous."
  );

  for (const providerCode of ["upstox", "zerodha_kite", "dhanhq_partner"]) {
    const non2xx = normalizer.normalizeProviderSubmissionObservation({
      providerCode,
      observedAt,
      transportState: "response_received",
      httpStatus: 429,
      providerRequestId: "req-rate-limit",
      body: {
        status: "success",
        data: {
          order_id: "should-not-be-trusted",
          order_ids: ["should-not-be-trusted"]
        },
        orderId: "should-not-be-trusted",
        orderStatus: "PENDING"
      }
    });

    assert(
      non2xx.status === "unknown_reconciling" &&
        non2xx.providerOrderId === undefined &&
        non2xx.providerRequestId === "req-rate-limit",
      `${providerCode} non-2xx response must not be converted to success/rejection without provider-specific certainty.`
    );
  }

  const transportUnknown = normalizer.normalizeProviderSubmissionObservation({
    providerCode: "upstox",
    observedAt,
    transportState: "transport_unknown",
    providerRequestId: "req-timeout"
  });

  assert(
    transportUnknown.status === "unknown_reconciling" &&
      transportUnknown.providerRequestId === "req-timeout",
    "Transport ambiguity must normalize directly to unknown_reconciling."
  );

  assertTypeError(
    () =>
      normalizer.normalizeProviderSubmissionObservation({
        providerCode: "upstox",
        observedAt,
        transportState: "transport_unknown",
        httpStatus: 504
      }),
    /transport_unknown observation must not include httpStatus/
  );

  assertTypeError(
    () =>
      normalizer.normalizeProviderSubmissionObservation({
        providerCode: "upstox",
        observedAt,
        transportState: "response_received",
        httpStatus: 99,
        body: {}
      }),
    /httpStatus must be an integer between 100 and 599/
  );

  assertTypeError(
    () =>
      normalizer.normalizeProviderSubmissionObservation({
        providerCode: "upstox",
        observedAt: "not-a-timestamp",
        transportState: "transport_unknown"
      }),
    /observedAt/
  );

  assertTypeError(
    () =>
      normalizer.normalizeProviderSubmissionObservation({
        providerCode: "upstox",
        observedAt,
        transportState: "transport_unknown",
        providerRequestId: "   "
      }),
    /providerRequestId is required/
  );

  assertTypeError(
    () =>
      normalizer.normalizeProviderSubmissionObservation({
        providerCode: "future_broker",
        observedAt,
        transportState: "response_received",
        httpStatus: 200,
        body: {}
      }),
    /providerCode is not supported/
  );

  console.log(
    "Provider submission normalizer tests passed: broker acknowledgements, Dhan terminal rejection, malformed/multi-order ambiguity, non-2xx fail-closed behavior and transport uncertainty verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
