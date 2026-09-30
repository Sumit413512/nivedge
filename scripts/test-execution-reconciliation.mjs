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
  assert(expectedMessage.test(thrown.message), `Unexpected TypeError message: ${thrown.message}`);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-reconciliation-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/execution-controls.ts",
      "src/domain/execution-pretrade.ts",
      "src/domain/provider-execution-readiness.ts",
      "src/domain/provider-order-compatibility.ts",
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
    `Reconciliation test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const execution = require(join(tempDir, "execution.js"));
  const submission = require(join(tempDir, "execution-submission.js"));
  const executionControls = require(join(tempDir, "execution-controls.js"));
  const pretrade = require(join(tempDir, "execution-pretrade.js"));
  const providerReadiness = require(
    join(tempDir, "provider-execution-readiness.js")
  );
  const providerCompatibility = require(
    join(tempDir, "provider-order-compatibility.js")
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

  function safetyPermits(intent) {
    const evaluatedAt = "2026-09-28T10:04:00+05:30";
    const controlPermit =
      executionControls.requireExecutionControlsForLiveSubmission({
        intent,
        providerCode: "upstox",
        controls: {
          global: {
            scope: "global",
            enabled: true,
            controlReference: "global-v1",
            checkedAt: evaluatedAt
          },
          provider: {
            scope: "provider",
            providerCode: "upstox",
            enabled: true,
            controlReference: "provider-upstox-v1",
            checkedAt: evaluatedAt
          },
          accountConnection: {
            scope: "account_connection",
            brokerConnectionId: "broker-001",
            enabled: true,
            controlReference: "account-broker-001-v1",
            checkedAt: evaluatedAt
          },
          opportunity: {
            scope: "opportunity",
            opportunityVersionId: "opp-v1",
            enabled: true,
            controlReference: "opportunity-opp-v1-v1",
            checkedAt: evaluatedAt
          }
        },
        evaluatedAt
      });

    const preTradePermit = pretrade.requirePreTradeSafetyForLiveSubmission({
      intent,
      opportunity: {
        opportunityId: "opp",
        versionId: "opp-v1",
        versionNumber: 1,
        status: "published",
        expertProfileId: "expert-001",
        instrument: order.instrument,
        direction: "long",
        executionMode: "live",
        publishedAt: "2026-09-28T09:45:00+05:30",
        validUntil: "2026-09-28T10:10:00+05:30"
      },
      brokerConnection: {
        id: "broker-001",
        brokerCode: "upstox",
        status: "active",
        capabilities: ["order_place", "market_quotes", "margin_estimate"],
        lastSuccessfulSyncAt: "2026-09-28T10:03:50+05:30",
        requiresReauthorization: false
      },
      providerCode: "upstox",
      marketReference: {
        instrument: order.instrument,
        price: 1500,
        observedAt: "2026-09-28T10:03:50+05:30",
        marketState: "open",
        sourceReference: "quote:reconcile"
      },
      riskAcknowledgement: {
        executionIntentId: intent.id,
        userId: intent.userId,
        orderDraftVersion: intent.orderDraftVersion,
        acknowledgedAt: "2026-09-28T10:03:40+05:30",
        acknowledgementReference: "risk-ack:reconcile",
        disclosureVersionReference: "risk-disclosure:v1"
      },
      marginEstimate: {
        brokerConnectionId: "broker-001",
        requiredAmount: 12000,
        availableAmount: 50000,
        observedAt: "2026-09-28T10:03:50+05:30",
        sourceReference: "margin:reconcile"
      },
      policy: {
        policyReference: "pretrade-policy:v1",
        maxBrokerConnectionSyncAgeSeconds: 30,
        maxMarketReferenceAgeSeconds: 30,
        maxMarginEvidenceAgeSeconds: 30,
        maxQuantity: 1000,
        maxEstimatedNotional: 1000000,
        maxOrderPriceDeviationBps: 500,
        allowedMarketStates: ["open"],
        marginEvidenceRequirement: "required"
      },
      evaluatedAt
    });

    const providerReadinessPermit =
      providerReadiness.requireProviderExecutionReadinessForLiveSubmission({
        requirements: {
          providerCode: "upstox",
          policyReference: "broker-provider-policy:upstox:2026-09-30",
          serverCredentialRequired: true,
          staticIpRequiredForOrderMutation: true
        },
        environment: {
          providerCode: "upstox",
          checkedAt: evaluatedAt,
          evidenceReference: "provider-env:upstox:reconcile",
          liveAccessApproved: true,
          serverCredentialConfigured: true,
          outboundStaticIp: "203.0.113.10",
          registeredStaticIps: ["203.0.113.10"],
          staticIpEvidenceReference: "provider-static-ip:upstox:reconcile"
        },
        evaluatedAt
      });

    const providerCompatibilityPermit =
      providerCompatibility.requireProviderOrderCompatibilityForLiveSubmission({
        intent,
        providerCode: "upstox",
        policy: {
          providerCode: "upstox",
          policyReference: "broker-order-compatibility:upstox:2026-09-30",
          providerInstrumentReferenceRequired: true,
          providerMarketCodeRequired: false,
          marketCodes: {},
          orderTypeCodes: {
            market: "MARKET",
            limit: "LIMIT",
            stop_market: "SL-M",
            stop_limit: "SL"
          },
          validityCodes: {
            day: "DAY",
            ioc: "IOC"
          },
          productCodesByMarket: {
            delivery: { NSE: "D" },
            intraday: { NSE: "I" }
          },
          liveEnabledOrderTypes: ["limit", "stop_limit"]
        },
        instrumentEvidence: {
          providerCode: "upstox",
          canonicalInstrumentId: order.instrument.instrumentId,
          providerInstrumentReference: order.instrument.brokerInstrumentId,
          observedAt: "2026-09-28T10:03:50+05:30",
          validUntil: "2026-09-28T15:30:00+05:30",
          sourceReference: "provider-instrument-master:upstox:2026-09-30",
          quantityStep: 1,
          tickSize: 0.05,
          allowedProviderOrderTypeCodes: ["LIMIT", "SL"],
          allowedProviderProductCodes: ["D", "I"]
        },
        evaluatedAt
      });

    return {
      controlPermit,
      preTradePermit,
      providerReadinessPermit,
      providerCompatibilityPermit,
      evaluatedAt
    };
  }

  function createUnknownAttempt({ providerOrderId, providerRequestId } = {}) {
    const draft = execution.createExecutionIntent({
      id: "intent-reconcile",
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
      id: "confirmation-reconcile",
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
    const prepared = submission.createExecutionSubmissionAttempt(
      consumed.intent,
      consumed.confirmation,
      "attempt-reconcile"
    );
    const permits = safetyPermits(consumed.intent);
    const dispatched = submission.markExecutionSubmissionAttemptDispatched(
      consumed.intent,
      prepared,
      permits.evaluatedAt,
      permits.controlPermit,
      permits.preTradePermit,
      permits.providerReadinessPermit,
      permits.providerCompatibilityPermit
    );
    return submission.applyExecutionSubmissionOutcome(
      consumed.intent,
      dispatched,
      {
        status: "unknown_reconciling",
        ...(providerOrderId === undefined ? {} : { providerOrderId }),
        ...(providerRequestId === undefined ? {} : { providerRequestId }),
        observedAt: "2026-09-28T10:05:00+05:30"
      }
    );
  }

  const unknown = createUnknownAttempt();

  const stillUnknown = submission.applyExecutionSubmissionReconciliationOutcome(
    unknown.intent,
    unknown.attempt,
    {
      resolution: "still_unknown",
      checkedAt: "2026-09-28T10:06:00+05:30"
    }
  );

  assert(
    stillUnknown.intent.status === "unknown_reconciling" &&
      stillUnknown.attempt.status === "unknown_reconciling",
    "still_unknown must remain non-retry-safe."
  );
  assert(
    stillUnknown.attempt.lastReconciledAt === "2026-09-28T10:06:00+05:30",
    "still_unknown must record reconciliation time."
  );
  assert(
    stillUnknown.attempt.preTradePolicyReference === "pretrade-policy:v1" &&
      stillUnknown.attempt.liveControlReferences?.length === 4 &&
      stillUnknown.attempt.providerReadinessPolicyReference ===
        "broker-provider-policy:upstox:2026-09-30" &&
      stillUnknown.attempt.providerCompatibilityPolicyReference ===
        "broker-order-compatibility:upstox:2026-09-30" &&
      stillUnknown.attempt.providerInstrumentEvidenceReference ===
        "provider-instrument-master:upstox:2026-09-30" &&
      stillUnknown.attempt.providerQuantityStep === 1 &&
      stillUnknown.attempt.providerTickSize === 0.05,
    "Reconciliation must preserve the original durable safety proof."
  );

  const stillUnknownAgain =
    submission.applyExecutionSubmissionReconciliationOutcome(
      stillUnknown.intent,
      stillUnknown.attempt,
      {
        resolution: "still_unknown",
        checkedAt: "2026-09-28T10:07:00+05:30"
      }
    );

  assert(
    stillUnknownAgain.attempt.lastReconciledAt === "2026-09-28T10:07:00+05:30",
    "Repeated reconciliation must advance monotonically."
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        stillUnknownAgain.intent,
        stillUnknownAgain.attempt,
        {
          resolution: "still_unknown",
          checkedAt: "2026-09-28T10:06:59+05:30"
        }
      ),
    /checkedAt cannot be earlier than attempt\.lastReconciledAt/
  );

  const conflict = submission.applyExecutionSubmissionReconciliationOutcome(
    stillUnknownAgain.intent,
    stillUnknownAgain.attempt,
    {
      resolution: "conflict",
      checkedAt: "2026-09-28T10:08:00+05:30",
      conflictReason: "Multiple plausible provider orders matched.",
      candidateProviderOrderIds: [
        " provider-order-a ",
        "provider-order-a",
        "provider-order-b"
      ]
    }
  );

  assert(
    conflict.intent.status === "unknown_reconciling" &&
      conflict.attempt.status === "unknown_reconciling",
    "Conflict must remain non-retry-safe."
  );
  assert(
    conflict.attempt.lastConflictCandidateProviderOrderIds.length === 2,
    "Conflict provider-order candidates should be normalized and deduplicated."
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        unknown.attempt,
        {
          resolution: "conflict",
          checkedAt: "2026-09-28T10:06:00+05:30",
          conflictReason: "No usable candidate.",
          candidateProviderOrderIds: []
        }
      ),
    /must contain at least one provider order ID/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionAttempt(
        conflict.intent,
        {
          id: "confirmation-reconcile",
          intentId: "intent-reconcile",
          userId: "user-001",
          orderDraftVersion: 1,
          confirmedAt: "2026-09-28T10:02:00+05:30",
          confirmationNonceHash: "nonce-hash",
          consumedAt: "2026-09-28T10:03:00+05:30"
        },
        "attempt-retry"
      ),
    /execution intent status=unknown_reconciling/
  );

  const matchedFilled =
    submission.applyExecutionSubmissionReconciliationOutcome(
      unknown.intent,
      unknown.attempt,
      {
        resolution: "matched",
        checkedAt: "2026-09-28T10:06:00+05:30",
        providerOrderId: "provider-order-filled",
        normalizedStatus: "filled"
      }
    );

  assert(
    matchedFilled.intent.status === "filled",
    "Matched filled reconciliation must advance the execution intent to filled."
  );
  assert(
    matchedFilled.attempt.status === "broker_acknowledged" &&
      matchedFilled.attempt.providerOrderId === "provider-order-filled",
    "Matched non-rejected order must establish provider association."
  );

  const matchedRejected =
    submission.applyExecutionSubmissionReconciliationOutcome(
      unknown.intent,
      unknown.attempt,
      {
        resolution: "matched",
        checkedAt: "2026-09-28T10:06:00+05:30",
        providerOrderId: "provider-order-rejected",
        normalizedStatus: "rejected",
        rejectionReason: "Exchange rejected order"
      }
    );

  assert(
    matchedRejected.intent.status === "rejected" &&
      matchedRejected.attempt.status === "rejected",
    "Matched rejected reconciliation must become terminal rejected state."
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        unknown.attempt,
        {
          resolution: "matched",
          checkedAt: "2026-09-28T10:06:00+05:30",
          providerOrderId: "provider-order-invalid",
          normalizedStatus: "rejected"
        }
      ),
    /rejectionReason must be a non-empty string/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        unknown.attempt,
        {
          resolution: "matched",
          checkedAt: "2026-09-28T10:06:00+05:30",
          providerOrderId: "provider-order-invalid",
          normalizedStatus: "mystery_state"
        }
      ),
    /normalizedStatus is not supported/
  );

  const unknownWithProviderOrder = createUnknownAttempt({
    providerOrderId: "provider-order-original"
  });

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknownWithProviderOrder.intent,
        unknownWithProviderOrder.attempt,
        {
          resolution: "matched",
          checkedAt: "2026-09-28T10:06:00+05:30",
          providerOrderId: "provider-order-different",
          normalizedStatus: "broker_acknowledged"
        }
      ),
    /providerOrderId conflicts with provider identity already recorded/
  );

  const unknownWithRequest = createUnknownAttempt({
    providerRequestId: "provider-request-original"
  });

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknownWithRequest.intent,
        unknownWithRequest.attempt,
        {
          resolution: "matched",
          checkedAt: "2026-09-28T10:06:00+05:30",
          providerOrderId: "provider-order-1",
          providerRequestId: "provider-request-different",
          normalizedStatus: "broker_acknowledged"
        }
      ),
    /providerRequestId conflicts with provider identity already recorded/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        { ...unknown.intent, status: "submitting" },
        unknown.attempt,
        {
          resolution: "still_unknown",
          checkedAt: "2026-09-28T10:06:00+05:30"
        }
      ),
    /execution intent status=submitting/
  );

  assertTypeError(
    () =>
      submission.applyExecutionSubmissionReconciliationOutcome(
        unknown.intent,
        { ...unknown.attempt, status: "dispatched" },
        {
          resolution: "still_unknown",
          checkedAt: "2026-09-28T10:06:00+05:30"
        }
      ),
    /submission attempt status=dispatched/
  );

  console.log(
    "Execution reconciliation tests passed: durable safety proof survives ambiguity, still-unknown/conflict remain non-retry-safe, matched states and provider identity consistency verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
