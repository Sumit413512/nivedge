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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-submission-attempt-"));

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
    `Submission attempt test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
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

  const draft = execution.createExecutionIntent({
    id: "intent-001",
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
    id: "confirmation-001",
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

  function createSafetyPermits(evaluatedAt = "2026-09-28T10:04:30+05:30") {
    const controls = {
      global: {
        scope: "global",
        enabled: true,
        controlReference: "global-live-execution-v1",
        checkedAt: "2026-09-28T10:04:20+05:30"
      },
      provider: {
        scope: "provider",
        providerCode: "upstox",
        enabled: true,
        controlReference: "provider-upstox-v1",
        checkedAt: "2026-09-28T10:04:20+05:30"
      },
      accountConnection: {
        scope: "account_connection",
        brokerConnectionId: "broker-001",
        enabled: true,
        controlReference: "account-broker-001-v1",
        checkedAt: "2026-09-28T10:04:20+05:30"
      },
      opportunity: {
        scope: "opportunity",
        opportunityVersionId: "opp-v1",
        enabled: true,
        controlReference: "opportunity-opp-v1-v1",
        checkedAt: "2026-09-28T10:04:20+05:30"
      }
    };

    const controlPermit =
      executionControls.requireExecutionControlsForLiveSubmission({
        intent: consumed.intent,
        providerCode: "upstox",
        controls,
        evaluatedAt
      });

    const preTradePermit = pretrade.requirePreTradeSafetyForLiveSubmission({
      intent: consumed.intent,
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
        lastSuccessfulSyncAt: "2026-09-28T10:04:20+05:30",
        requiresReauthorization: false
      },
      providerCode: "upstox",
      marketReference: {
        instrument: order.instrument,
        price: 1500,
        observedAt: "2026-09-28T10:04:20+05:30",
        marketState: "open",
        sourceReference: "quote:upstox:INFY:100420"
      },
      riskAcknowledgement: {
        executionIntentId: "intent-001",
        userId: "user-001",
        orderDraftVersion: 1,
        acknowledgedAt: "2026-09-28T10:04:10+05:30",
        acknowledgementReference: "risk-ack:intent-001:v1",
        disclosureVersionReference: "risk-disclosure:2026-09-v3"
      },
      marginEstimate: {
        brokerConnectionId: "broker-001",
        requiredAmount: 12000,
        availableAmount: 50000,
        observedAt: "2026-09-28T10:04:20+05:30",
        sourceReference: "margin:upstox:broker-001:100420"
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
          evidenceReference: "provider-env:upstox:dispatch",
          liveAccessApproved: true,
          serverCredentialConfigured: true,
          outboundStaticIp: "203.0.113.10",
          registeredStaticIps: ["203.0.113.10", "203.0.113.11"],
          staticIpEvidenceReference: "provider-static-ip:upstox:user-001"
        },
        evaluatedAt
      });

    const providerCompatibilityPermit =
      providerCompatibility.requireProviderOrderCompatibilityForLiveSubmission({
        intent: consumed.intent,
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
      providerCompatibilityPermit
    };
  }

  const attempt = submission.createExecutionSubmissionAttempt(
    consumed.intent,
    consumed.confirmation,
    "attempt-001"
  );
  const repeatedConstruction = submission.createExecutionSubmissionAttempt(
    consumed.intent,
    consumed.confirmation,
    "attempt-reconstructed-after-request-retry"
  );

  assert(attempt.status === "prepared", "New submission attempt must start prepared.");
  assert(
    attempt.preparedAt === consumed.confirmation.consumedAt,
    "Attempt preparation must bind to confirmation consumption time."
  );
  assert(
    attempt.idempotencyReference === repeatedConstruction.idempotencyReference,
    "Same logical submission must derive the same idempotency reference across retries."
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionAttempt(
        confirmed.intent,
        confirmed.confirmation,
        "attempt-invalid-unconsumed"
      ),
    /execution intent status=confirmed/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionAttempt(
        consumed.intent,
        { ...consumed.confirmation, consumedAt: undefined },
        "attempt-invalid-unconsumed"
      ),
    /must be consumed/
  );

  const permits = createSafetyPermits();

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:02:59+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        permits.providerReadinessPermit,
        permits.providerCompatibilityPermit
      ),
    /cannot be earlier than attempt\.preparedAt/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        { ...attempt, executionIntentId: "different-intent" },
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        permits.providerReadinessPermit,
        permits.providerCompatibilityPermit
      ),
    /does not match the exact intent\/user\/broker\/order-draft version/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        undefined,
        permits.preTradePermit,
        permits.providerReadinessPermit,
        permits.providerCompatibilityPermit
      ),
    /valid live execution control permit is required/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        undefined,
        permits.providerReadinessPermit,
        permits.providerCompatibilityPermit
      ),
    /valid pre-trade safety permit is required/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        undefined,
        permits.providerCompatibilityPermit
      ),
    /valid provider execution readiness permit is required/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        { ...permits.controlPermit, providerCode: "zerodha_kite" },
        permits.preTradePermit,
        permits.providerReadinessPermit,
        permits.providerCompatibilityPermit
      ),
    /must target the same provider/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:31+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        permits.providerReadinessPermit,
        permits.providerCompatibilityPermit
      ),
    /must be evaluated at the dispatch timestamp/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        {
          ...permits.providerReadinessPermit,
          providerCode: "zerodha_kite"
        },
        permits.providerCompatibilityPermit
      ),
    /must target the same provider/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        {
          ...permits.providerReadinessPermit,
          evaluatedAt: "2026-09-28T10:04:29+05:30"
        },
        permits.providerCompatibilityPermit
      ),
    /Provider execution readiness permit must be evaluated at the dispatch timestamp/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        {
          ...permits.providerReadinessPermit,
          outboundStaticIp: "203.0.113.99"
        },
        permits.providerCompatibilityPermit
      ),
    /outbound static IP must match registered static-IP evidence/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        {
          ...permits.preTradePermit,
          brokerConnectionLastSuccessfulSyncAt:
            "2026-09-28T10:03:59+05:30"
        },
        permits.providerReadinessPermit,
        permits.providerCompatibilityPermit
      ),
    /broker connection sync evidence is stale at dispatch/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        {
          ...permits.preTradePermit,
          brokerConnectionLastSuccessfulSyncAt:
            "2026-09-28T10:04:31+05:30"
        },
        permits.providerReadinessPermit,
        permits.providerCompatibilityPermit
      ),
    /cannot be later than dispatchedAt/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        consumed.intent.expiresAt,
        {
          ...permits.controlPermit,
          evaluatedAt: consumed.intent.expiresAt
        },
        {
          ...permits.preTradePermit,
          evaluatedAt: consumed.intent.expiresAt
        },
        {
          ...permits.providerReadinessPermit,
          evaluatedAt: consumed.intent.expiresAt
        },
        {
          ...permits.providerCompatibilityPermit,
          evaluatedAt: consumed.intent.expiresAt
        }
      ),
    /dispatchedAt must be earlier than intent\.expiresAt/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        permits.providerReadinessPermit,
        undefined
      ),
    /valid provider order compatibility permit is required/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        permits.providerReadinessPermit,
        {
          ...permits.providerCompatibilityPermit,
          providerCode: "zerodha_kite"
        }
      ),
    /must target the same provider/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        permits.providerReadinessPermit,
        {
          ...permits.providerCompatibilityPermit,
          providerInstrumentReference: "different-instrument"
        }
      ),
    /instrument reference must match/
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        attempt,
        "2026-09-28T10:04:30+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        permits.providerReadinessPermit,
        {
          ...permits.providerCompatibilityPermit,
          providerProductCode: "I"
        }
      ),
    /compatibility reference does not match/
  );

  const dispatched = submission.markExecutionSubmissionAttemptDispatched(
    consumed.intent,
    attempt,
    "2026-09-28T10:04:30+05:30",
    permits.controlPermit,
    permits.preTradePermit,
    permits.providerReadinessPermit,
    permits.providerCompatibilityPermit
  );

  assert(dispatched.status === "dispatched", "Prepared attempt should become dispatched.");
  assert(
    dispatched.providerCode === "upstox" &&
      dispatched.liveControlReferences?.length === 4 &&
      dispatched.preTradeEvidenceReferences?.length === 4,
    "Dispatched attempt must persist kill-control and pre-trade safety evidence."
  );
  assert(
    dispatched.preTradeEstimatedNotional === 15000 &&
      dispatched.preTradeReferencePrice === 1500 &&
      dispatched.preTradeBrokerConnectionLastSuccessfulSyncAt ===
        "2026-09-28T10:04:20+05:30" &&
      dispatched.preTradeMaxBrokerConnectionSyncAgeSeconds === 30,
    "Dispatched attempt must retain pre-trade pricing/notional and broker-sync freshness evidence."
  );
  assert(
    dispatched.providerReadinessPolicyReference ===
      "broker-provider-policy:upstox:2026-09-30" &&
      dispatched.providerReadinessEnvironmentEvidenceReference ===
        "provider-env:upstox:dispatch" &&
      dispatched.providerReadinessStaticIpRequiredForOrderMutation === true &&
      dispatched.providerReadinessOutboundStaticIp === "203.0.113.10" &&
      dispatched.providerReadinessMatchedRegisteredStaticIp ===
        "203.0.113.10",
    "Dispatched attempt must retain provider execution readiness proof."
  );
  assert(
    dispatched.providerCompatibilityPolicyReference ===
      "broker-order-compatibility:upstox:2026-09-30" &&
      dispatched.providerInstrumentEvidenceReference ===
        "provider-instrument-master:upstox:2026-09-30" &&
      dispatched.providerInstrumentEvidenceObservedAt ===
        "2026-09-28T10:03:50+05:30" &&
      dispatched.providerInstrumentEvidenceValidUntil ===
        "2026-09-28T15:30:00+05:30" &&
      dispatched.providerQuantityStep === 1 &&
      dispatched.providerTickSize === 0.05,
    "Dispatched attempt must retain provider instrument compatibility proof."
  );

  assertTypeError(
    () =>
      submission.markExecutionSubmissionAttemptDispatched(
        consumed.intent,
        dispatched,
        "2026-09-28T10:05:00+05:30",
        permits.controlPermit,
        permits.preTradePermit,
        permits.providerReadinessPermit,
        permits.providerCompatibilityPermit
      ),
    /status=dispatched/
  );

  const command = submission.createExecutionSubmissionCommand(
    consumed.intent,
    dispatched
  );

  assert(
    command.executionIntentId === "intent-001" &&
      command.submissionAttemptId === "attempt-001" &&
      command.brokerConnectionId === "broker-001",
    "Broker command must derive intent, attempt and exact broker-connection identity from the durable dispatched attempt."
  );
  assert(
    command.idempotencyReference === attempt.idempotencyReference,
    "Broker command must reuse the stable idempotency reference."
  );
  assert(command.order.quantity === 10, "Broker command must use the canonical order snapshot.");
  assert(
    command.providerCode === "upstox" &&
      command.controlReferences.length === 4 &&
      command.preTradeEvidenceReferences.length === 4 &&
      command.preTradePolicyReference === "pretrade-policy:v1",
    "Broker command must retain persisted execution-control and pre-trade audit evidence."
  );
  assert(
    command.referencePrice === 1500 &&
      command.estimatedNotional === 15000 &&
      command.brokerConnectionLastSuccessfulSyncAt ===
        "2026-09-28T10:04:20+05:30" &&
      command.maxBrokerConnectionSyncAgeSeconds === 30,
    "Broker command must carry validated pre-trade reference price, notional and broker-sync freshness evidence."
  );
  assert(
    command.providerReadinessPolicyReference ===
      "broker-provider-policy:upstox:2026-09-30" &&
      command.providerReadinessEnvironmentEvidenceReference ===
        "provider-env:upstox:dispatch" &&
      command.providerReadinessStaticIpRequiredForOrderMutation === true &&
      command.providerReadinessOutboundStaticIp === "203.0.113.10" &&
      command.providerReadinessMatchedRegisteredStaticIp ===
        "203.0.113.10",
    "Broker command must carry durable provider execution readiness evidence."
  );
  assert(
    command.providerCompatibilityPolicyReference ===
      "broker-order-compatibility:upstox:2026-09-30" &&
      command.providerInstrumentEvidenceReference ===
        "provider-instrument-master:upstox:2026-09-30" &&
      command.providerQuantityStep === 1 &&
      command.providerTickSize === 0.05,
    "Broker command must carry durable provider instrument compatibility evidence."
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        { ...dispatched, liveControlReferences: undefined }
      ),
    /must retain all four live execution control references/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        { ...dispatched, preTradeEvidenceReferences: undefined }
      ),
    /must retain required pre-trade evidence references/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        {
          ...dispatched,
          preTradeEvaluatedAt: "2026-09-28T10:04:29+05:30"
        }
      ),
    /safety evaluations must match the dispatch timestamp/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        {
          ...dispatched,
          preTradeBrokerConnectionLastSuccessfulSyncAt:
            "2026-09-28T10:03:59+05:30"
        }
      ),
    /broker sync evidence is stale for its recorded pre-trade policy/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        {
          ...dispatched,
          providerReadinessOutboundStaticIp: "203.0.113.99"
        }
      ),
    /outbound static IP must match/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        {
          ...dispatched,
          providerInstrumentEvidenceValidUntil:
            "2026-09-28T10:04:30+05:30"
        }
      ),
    /provider instrument evidence is expired at dispatch/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        {
          ...dispatched,
          providerQuantityStep: 3
        }
      ),
    /provider quantity step does not align with order quantity/
  );

  const forgedTickSize = 0.07;
  const forgedTickCompatibilityReference =
    providerCompatibility.createProviderOrderCompatibilityReference({
      executionIntentId: dispatched.executionIntentId,
      orderDraftVersion: dispatched.orderDraftVersion,
      providerCode: dispatched.providerCode,
      policyReference: dispatched.providerCompatibilityPolicyReference,
      providerInstrumentReference: dispatched.providerInstrumentReference,
      ...(dispatched.providerMarketCode === undefined
        ? {}
        : { providerMarketCode: dispatched.providerMarketCode }),
      providerOrderTypeCode: dispatched.providerOrderTypeCode,
      providerProductCode: dispatched.providerProductCode,
      providerValidityCode: dispatched.providerValidityCode,
      instrumentEvidenceReference:
        dispatched.providerInstrumentEvidenceReference,
      instrumentEvidenceObservedAt:
        dispatched.providerInstrumentEvidenceObservedAt,
      instrumentEvidenceValidUntil:
        dispatched.providerInstrumentEvidenceValidUntil,
      quantityStep: dispatched.providerQuantityStep,
      tickSize: forgedTickSize
    });

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        {
          ...dispatched,
          providerTickSize: forgedTickSize,
          providerCompatibilityReference: forgedTickCompatibilityReference
        }
      ),
    /provider tick size does not align with limitPrice/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        {
          ...dispatched,
          providerInstrumentEvidenceReference:
            "provider-instrument-master:upstox:tampered"
        }
      ),
    /provider compatibility reference does not match/
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionCommand(
        consumed.intent,
        {
          ...dispatched,
          dispatchedAt: consumed.intent.expiresAt,
          liveControlEvaluatedAt: consumed.intent.expiresAt,
          preTradeEvaluatedAt: consumed.intent.expiresAt
        }
      ),
    /attempt\.dispatchedAt must be earlier than intent\.expiresAt/
  );

  assertTypeError(
    () => submission.createExecutionSubmissionCommand(consumed.intent, attempt),
    /status=prepared/
  );

  const acknowledged = submission.applyExecutionSubmissionOutcome(
    consumed.intent,
    dispatched,
    {
      status: "broker_acknowledged",
      providerOrderId: "provider-order-001",
      providerRequestId: "provider-request-001",
      acknowledgedAt: "2026-09-28T10:05:00+05:30"
    }
  );
  assert(
    acknowledged.intent.status === "broker_acknowledged" &&
      acknowledged.attempt.status === "broker_acknowledged",
    "Acknowledgement must move both intent and attempt to broker_acknowledged."
  );

  const rejected = submission.applyExecutionSubmissionOutcome(
    consumed.intent,
    dispatched,
    {
      status: "rejected",
      providerRequestId: "provider-request-rejected",
      rejectedAt: "2026-09-28T10:05:00+05:30",
      rejectionReason: "Provider rejected order"
    }
  );
  assert(
    rejected.intent.status === "rejected" &&
      rejected.attempt.status === "rejected",
    "Authoritative rejection must be terminal for intent and attempt."
  );

  const unknown = submission.applyExecutionSubmissionOutcome(
    consumed.intent,
    dispatched,
    {
      status: "unknown_reconciling",
      providerRequestId: "provider-request-timeout",
      observedAt: "2026-09-28T10:05:00+05:30"
    }
  );
  assert(
    unknown.intent.status === "unknown_reconciling" &&
      unknown.attempt.status === "unknown_reconciling",
    "Ambiguous transport/provider outcome must enter unknown_reconciling."
  );

  const reconciliation =
    submission.createExecutionSubmissionReconciliationContext(
      unknown.intent,
      unknown.attempt
    );
  assert(
    reconciliation.submissionAttemptId === "attempt-001" &&
      reconciliation.brokerConnectionId === "broker-001" &&
      reconciliation.idempotencyReference === attempt.idempotencyReference,
    "Reconciliation must retain durable local submission and exact broker-connection identity."
  );
  assert(
    reconciliation.providerOrderId === undefined,
    "Reconciliation must remain possible without a provider order ID."
  );

  assertTypeError(
    () =>
      submission.createExecutionSubmissionAttempt(
        unknown.intent,
        consumed.confirmation,
        "attempt-blind-retry"
      ),
    /execution intent status=unknown_reconciling/
  );

  const recoveredUnknown = submission.applyExecutionSubmissionOutcome(
    consumed.intent,
    dispatched,
    {
      status: "unknown_reconciling",
      observedAt: "2026-09-28T10:06:00+05:30"
    }
  );
  const recoveredContext =
    submission.createExecutionSubmissionReconciliationContext(
      recoveredUnknown.intent,
      recoveredUnknown.attempt
    );
  assert(
    recoveredContext.submittedAt === "2026-09-28T10:04:30+05:30",
    "Restart recovery must reconcile from the original authorized dispatch time."
  );

  console.log(
    "Execution submission tests passed: stable idempotency, exact broker-connection binding, unexpired dispatch, durable safety evidence, broker-command reconstruction and unknown reconciliation verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
