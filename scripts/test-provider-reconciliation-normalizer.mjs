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
  join(tmpdir(), "nivedge-provider-reconciliation-normalizer-")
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
      "src/modules/brokers/reconciliation-normalizer.ts",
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
    `Provider reconciliation normalizer compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const correlation = require(
    join(tempDir, "domain", "provider-correlation.js")
  );
  const normalizer = require(
    join(tempDir, "modules", "brokers", "reconciliation-normalizer.js")
  );

  const checkedAt = "2026-10-01T12:30:00+05:30";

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
      submittedAt: "2026-10-01T12:00:00+05:30"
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

  function observe(reconciliationInput, overrides = {}) {
    return normalizer.normalizeProviderReconciliationObservation({
      reconciliation: reconciliationInput,
      observation: {
        providerCode: reconciliationInput.providerCode,
        checkedAt,
        transportState: "response_received",
        httpStatus: 200,
        ...overrides
      }
    });
  }

  const upstoxDirectContext = reconciliation("upstox", {
    providerOrderId: "240108010445130"
  });
  const upstoxDirectFilled = observe(upstoxDirectContext, {
    providerRequestId: "upstox-request-1",
    body: {
      status: "success",
      data: {
        order_id: "240108010445130",
        tag: upstoxDirectContext.providerCorrelationReference,
        status: "complete",
        quantity: 10,
        filled_quantity: 10
      }
    }
  });

  assert(
    upstoxDirectFilled.resolution === "matched" &&
      upstoxDirectFilled.normalizedStatus === "filled" &&
      upstoxDirectFilled.providerOrderId === "240108010445130" &&
      upstoxDirectFilled.providerRequestId === "upstox-request-1",
    "Upstox direct complete evidence must normalize to filled with exact provider identity."
  );

  const upstoxCorrelationContext = reconciliation("upstox");
  const upstoxPartial = observe(upstoxCorrelationContext, {
    body: {
      status: "success",
      data: [
        {
          order_id: "240108010445131",
          tag: upstoxCorrelationContext.providerCorrelationReference,
          status: "put order req received",
          quantity: 10,
          filled_quantity: 0
        },
        {
          order_id: "240108010445131",
          tag: upstoxCorrelationContext.providerCorrelationReference,
          status: "open",
          quantity: 10,
          filled_quantity: 4
        },
        {
          order_id: "unrelated-order",
          tag: "OTHER-TAG",
          status: "complete",
          quantity: 10,
          filled_quantity: 10
        }
      ]
    }
  });

  assert(
    upstoxPartial.resolution === "matched" &&
      upstoxPartial.normalizedStatus === "partially_filled" &&
      upstoxPartial.providerOrderId === "240108010445131",
    "Upstox exact-tag history must ignore unrelated orders and preserve partial-fill evidence."
  );

  const upstoxDuplicate = observe(upstoxCorrelationContext, {
    body: {
      status: "success",
      data: [
        {
          order_id: "240108010445131",
          tag: upstoxCorrelationContext.providerCorrelationReference,
          status: "open",
          quantity: 10,
          filled_quantity: 0
        },
        {
          order_id: "240108010445132",
          tag: upstoxCorrelationContext.providerCorrelationReference,
          status: "open",
          quantity: 10,
          filled_quantity: 0
        }
      ]
    }
  });

  assert(
    upstoxDuplicate.resolution === "conflict" &&
      upstoxDuplicate.candidateProviderOrderIds.length === 2,
    "One Upstox Nivedge correlation matching multiple provider orders must be an explicit conflict."
  );

  const upstoxUnknownStatus = observe(upstoxCorrelationContext, {
    body: {
      status: "success",
      data: [
        {
          order_id: "240108010445131",
          tag: upstoxCorrelationContext.providerCorrelationReference,
          status: "future provider status",
          quantity: 10,
          filled_quantity: 0
        }
      ]
    }
  });

  assert(
    upstoxUnknownStatus.resolution === "still_unknown",
    "Unknown future Upstox states must fail closed."
  );

  const zerodhaCorrelationContext = reconciliation("zerodha_kite");
  const zerodhaPartial = observe(zerodhaCorrelationContext, {
    body: {
      status: "success",
      data: [
        {
          order_id: "151220000000000",
          tag: "OTHER-TAG",
          status: "COMPLETE",
          quantity: 10,
          filled_quantity: 10
        },
        {
          order_id: "151220000000001",
          tag: zerodhaCorrelationContext.providerCorrelationReference,
          status: "OPEN",
          quantity: 10,
          filled_quantity: 3
        }
      ]
    }
  });

  assert(
    zerodhaPartial.resolution === "matched" &&
      zerodhaPartial.normalizedStatus === "partially_filled" &&
      zerodhaPartial.providerOrderId === "151220000000001",
    "Zerodha daily orderbook reconciliation must exact-filter the Nivedge tag."
  );

  const zerodhaDirectContext = reconciliation("zerodha_kite", {
    providerOrderId: "151220000000002"
  });
  const zerodhaRejected = observe(zerodhaDirectContext, {
    body: {
      status: "success",
      data: [
        {
          order_id: "151220000000002",
          tag: zerodhaDirectContext.providerCorrelationReference,
          status: "OPEN PENDING",
          quantity: 10,
          filled_quantity: 0
        },
        {
          order_id: "151220000000002",
          tag: zerodhaDirectContext.providerCorrelationReference,
          status: "REJECTED",
          status_message: "RMS rejected the order.",
          quantity: 10,
          filled_quantity: 0
        }
      ]
    }
  });

  assert(
    zerodhaRejected.resolution === "matched" &&
      zerodhaRejected.normalizedStatus === "rejected" &&
      zerodhaRejected.rejectionReason === "RMS rejected the order.",
    "Zerodha authoritative rejection history must normalize to rejected with reason."
  );

  const zerodhaDuplicate = observe(zerodhaCorrelationContext, {
    body: {
      status: "success",
      data: [
        {
          order_id: "151220000000010",
          tag: zerodhaCorrelationContext.providerCorrelationReference,
          status: "OPEN",
          quantity: 10,
          filled_quantity: 0
        },
        {
          order_id: "151220000000011",
          tag: zerodhaCorrelationContext.providerCorrelationReference,
          status: "OPEN",
          quantity: 10,
          filled_quantity: 0
        }
      ]
    }
  });

  assert(
    zerodhaDuplicate.resolution === "conflict",
    "Zerodha exact-tag scan matching multiple provider orders must fail as conflict."
  );

  const dhanCorrelationContext = reconciliation("dhanhq_partner");

  const dhanPending = observe(dhanCorrelationContext, {
    body: {
      orderId: "112111182198",
      correlationId: dhanCorrelationContext.providerCorrelationReference,
      orderStatus: "PENDING",
      quantity: 10,
      filledQty: 0
    }
  });

  assert(
    dhanPending.resolution === "matched" &&
      dhanPending.normalizedStatus === "broker_acknowledged",
    "Dhan PENDING with zero fill must remain broker_acknowledged."
  );

  const dhanPartial = observe(dhanCorrelationContext, {
    body: {
      orderId: "112111182198",
      correlationId: dhanCorrelationContext.providerCorrelationReference,
      orderStatus: "PART_TRADED",
      quantity: 10,
      filledQty: 4
    }
  });

  assert(
    dhanPartial.resolution === "matched" &&
      dhanPartial.normalizedStatus === "partially_filled",
    "Dhan PART_TRADED with coherent quantity evidence must normalize to partially_filled."
  );

  const dhanFilled = observe(dhanCorrelationContext, {
    body: {
      orderId: "112111182198",
      correlationId: dhanCorrelationContext.providerCorrelationReference,
      orderStatus: "TRADED",
      quantity: 10,
      filledQty: 10
    }
  });

  assert(
    dhanFilled.resolution === "matched" &&
      dhanFilled.normalizedStatus === "filled",
    "Dhan TRADED with full fill evidence must normalize to filled."
  );

  const dhanCancelled = observe(dhanCorrelationContext, {
    body: {
      orderId: "112111182198",
      correlationId: dhanCorrelationContext.providerCorrelationReference,
      orderStatus: "CANCELLED",
      quantity: 10,
      filledQty: 0
    }
  });

  assert(
    dhanCancelled.resolution === "matched" &&
      dhanCancelled.normalizedStatus === "cancelled",
    "Dhan CANCELLED with zero fill must normalize to cancelled."
  );

  const dhanRejected = observe(dhanCorrelationContext, {
    body: {
      orderId: "112111182198",
      correlationId: dhanCorrelationContext.providerCorrelationReference,
      orderStatus: "REJECTED",
      quantity: 10,
      filledQty: 0,
      omsErrorDescription: "Insufficient margin."
    }
  });

  assert(
    dhanRejected.resolution === "matched" &&
      dhanRejected.normalizedStatus === "rejected" &&
      dhanRejected.rejectionReason === "Insufficient margin.",
    "Dhan REJECTED must preserve provider rejection reason."
  );

  const dhanCorrelationMismatch = observe(dhanCorrelationContext, {
    body: {
      orderId: "112111182198",
      correlationId: "NV000000000000000000",
      orderStatus: "PENDING",
      quantity: 10,
      filledQty: 0
    }
  });

  assert(
    dhanCorrelationMismatch.resolution === "conflict" &&
      dhanCorrelationMismatch.candidateProviderOrderIds[0] === "112111182198",
    "Dhan correlation drift must be explicit conflict evidence."
  );

  const dhanQuantityMismatch = observe(dhanCorrelationContext, {
    body: {
      orderId: "112111182198",
      correlationId: dhanCorrelationContext.providerCorrelationReference,
      orderStatus: "PENDING",
      quantity: 11,
      filledQty: 0
    }
  });

  assert(
    dhanQuantityMismatch.resolution === "conflict",
    "Provider quantity drift from the original Nivedge order must be conflict evidence."
  );

  const dhanPartialThenCancelled = observe(dhanCorrelationContext, {
    body: {
      orderId: "112111182198",
      correlationId: dhanCorrelationContext.providerCorrelationReference,
      orderStatus: "CANCELLED",
      quantity: 10,
      filledQty: 2
    }
  });

  assert(
    dhanPartialThenCancelled.resolution === "conflict",
    "A cancelled provider order with fill evidence must not collapse into a fill-blind cancelled state."
  );

  for (const providerCode of ["upstox", "zerodha_kite", "dhanhq_partner"]) {
    const context = reconciliation(providerCode);
    const non2xx = normalizer.normalizeProviderReconciliationObservation({
      reconciliation: context,
      observation: {
        providerCode,
        checkedAt,
        transportState: "response_received",
        httpStatus: 429,
        body: {
          status: "success",
          data: []
        }
      }
    });

    assert(
      non2xx.resolution === "still_unknown",
      `${providerCode} non-2xx reconciliation must stay unknown.`
    );

    const transportUnknown =
      normalizer.normalizeProviderReconciliationObservation({
        reconciliation: context,
        observation: {
          providerCode,
          checkedAt,
          transportState: "transport_unknown"
        }
      });

    assert(
      transportUnknown.resolution === "still_unknown",
      `${providerCode} transport ambiguity must stay unknown.`
    );
  }

  assertTypeError(
    () =>
      normalizer.normalizeProviderReconciliationObservation({
        reconciliation: reconciliation("upstox"),
        observation: {
          providerCode: "zerodha_kite",
          checkedAt,
          transportState: "response_received",
          httpStatus: 200,
          body: {}
        }
      }),
    /provider does not match/
  );

  assertTypeError(
    () =>
      normalizer.normalizeProviderReconciliationObservation({
        reconciliation: reconciliation("upstox"),
        observation: {
          providerCode: "upstox",
          checkedAt: "not-a-timestamp",
          transportState: "transport_unknown"
        }
      }),
    /checkedAt/
  );

  assertTypeError(
    () =>
      normalizer.normalizeProviderReconciliationObservation({
        reconciliation: reconciliation("upstox"),
        observation: {
          providerCode: "upstox",
          checkedAt,
          transportState: "transport_unknown",
          httpStatus: 504
        }
      }),
    /transport_unknown observation must not include httpStatus/
  );

  assertTypeError(
    () =>
      normalizer.normalizeProviderReconciliationObservation({
        reconciliation: reconciliation("upstox"),
        observation: {
          providerCode: "upstox",
          checkedAt,
          transportState: "response_received",
          httpStatus: 99,
          body: {}
        }
      }),
    /httpStatus must be an integer between 100 and 599/
  );

  console.log(
    "Provider reconciliation normalizer tests passed: exact identity/correlation binding, fill-aware status normalization, duplicate-order conflict detection, malformed/future-state fail-closed behavior and transport uncertainty verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
