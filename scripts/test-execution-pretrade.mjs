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

function blockerCodes(evaluation) {
  return evaluation.allowed ? [] : evaluation.blockers.map((blocker) => blocker.code);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-pretrade-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/execution-pretrade.ts",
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
    `Pre-trade test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const pretrade = require(join(tempDir, "execution-pretrade.js"));

  const intent = {
    id: "intent-001",
    userId: "user-001",
    brokerConnectionId: "broker-001",
    opportunityVersionId: "opp-v1",
    status: "submitting",
    orderDraft: {
      instrument: {
        market: "NSE",
        symbol: "INFY",
        instrumentId: "NSE_EQ|INE009A01021"
      },
      side: "buy",
      quantity: 10,
      orderType: "market",
      productType: "delivery",
    validity: "day"
    },
    orderDraftVersion: 1,
    createdAt: "2026-09-28T10:00:00+05:30",
    expiresAt: "2026-09-28T10:15:00+05:30"
  };

  const opportunity = {
    opportunityId: "opp",
    versionId: "opp-v1",
    versionNumber: 1,
    status: "published",
    expertProfileId: "expert-001",
    instrument: {
      market: "NSE",
      symbol: "INFY",
      instrumentId: "NSE_EQ|INE009A01021"
    },
    direction: "long",
    executionMode: "live",
    publishedAt: "2026-09-28T09:45:00+05:30",
    validUntil: "2026-09-28T10:10:00+05:30"
  };

  const brokerConnection = {
    id: "broker-001",
    brokerCode: "upstox",
    status: "active",
    capabilities: ["read_orders", "order_place", "market_quotes", "margin_estimate"],
    lastSuccessfulSyncAt: "2026-09-28T10:04:00+05:30",
    requiresReauthorization: false
  };

  const marketReference = {
    instrument: {
      market: "NSE",
      symbol: "INFY",
      instrumentId: "NSE_EQ|INE009A01021"
    },
    price: 1500,
    observedAt: "2026-09-28T10:04:50+05:30",
    marketState: "open",
    sourceReference: "quote:upstox:INFY:100450"
  };

  const riskAcknowledgement = {
    executionIntentId: "intent-001",
    userId: "user-001",
    orderDraftVersion: 1,
    acknowledgedAt: "2026-09-28T10:04:40+05:30",
    acknowledgementReference: "risk-ack:intent-001:v1",
    disclosureVersionReference: "risk-disclosure:2026-09-v3"
  };

  const marginEstimate = {
    brokerConnectionId: "broker-001",
    requiredAmount: 12000,
    availableAmount: 50000,
    observedAt: "2026-09-28T10:04:45+05:30",
    sourceReference: "margin:upstox:broker-001:100445"
  };

  const policy = {
    policyReference: "pretrade-policy:v1",
    maxBrokerConnectionSyncAgeSeconds: 120,
    maxMarketReferenceAgeSeconds: 30,
    maxMarginEvidenceAgeSeconds: 30,
    maxQuantity: 1000,
    maxEstimatedNotional: 1000000,
    maxOrderPriceDeviationBps: 500,
    allowedMarketStates: ["open"],
    marginEvidenceRequirement: "required"
  };

  const evaluatedAt = "2026-09-28T10:05:00+05:30";

  function evaluate(overrides = {}) {
    return pretrade.evaluatePreTradeSafety({
      intent,
      opportunity,
      brokerConnection,
      providerCode: "upstox",
      marketReference,
      riskAcknowledgement,
      marginEstimate,
      policy,
      evaluatedAt,
      ...overrides
    });
  }

  const allowed = evaluate();
  assert(allowed.allowed === true, "Valid pre-trade evidence should be allowed.");
  assert(
    allowed.executionIntentId === "intent-001" &&
      allowed.providerCode === "upstox" &&
      allowed.brokerConnectionId === "broker-001" &&
      allowed.opportunityVersionId === "opp-v1" &&
      allowed.orderDraftVersion === 1,
    "Permit must bind the exact intent/provider/broker/opportunity/order version."
  );
  assert(allowed.estimatedNotional === 15000, "Estimated notional should use quantity × supplied reference price.");
  assert(allowed.evidenceReferences.length === 4, "Required margin path should retain quote, risk, disclosure and margin references.");

  const required = pretrade.requirePreTradeSafetyForLiveSubmission({
    intent,
    opportunity,
    brokerConnection,
    providerCode: "upstox",
    marketReference,
    riskAcknowledgement,
    marginEstimate,
    policy,
    evaluatedAt
  });
  assert(required.allowed === true, "Final pre-trade enforcement should return an allowed permit.");

  const exactMarketCutoff = evaluate({
    marketReference: {
      ...marketReference,
      observedAt: "2026-09-28T10:04:30+05:30"
    }
  });
  assert(exactMarketCutoff.allowed === true, "Evidence exactly at max age should remain valid.");

  const optionalMargin = evaluate({
    marginEstimate: undefined,
    policy: {
      ...policy,
      marginEvidenceRequirement: "optional"
    }
  });
  assert(optionalMargin.allowed === true && optionalMargin.evidenceReferences.length === 3, "Optional margin policy should permit missing margin evidence without fabricating a reference.");

  const notPublished = evaluate({
    opportunity: { ...opportunity, status: "withdrawn" }
  });
  assert(blockerCodes(notPublished).includes("opportunity_not_published"), "Withdrawn opportunity must block live execution.");

  const notLive = evaluate({
    opportunity: { ...opportunity, executionMode: "paper" }
  });
  assert(blockerCodes(notLive).includes("opportunity_not_live"), "Paper opportunity must not authorize live execution.");

  const missingPublishedAt = evaluate({
    opportunity: { ...opportunity, publishedAt: undefined }
  });
  assert(blockerCodes(missingPublishedAt).includes("opportunity_publication_missing"), "Published opportunity without publication evidence must block.");

  const missingValidity = evaluate({
    opportunity: { ...opportunity, validUntil: undefined }
  });
  assert(blockerCodes(missingValidity).includes("opportunity_validity_missing"), "Live opportunity without validity evidence must block.");

  const expired = evaluate({
    opportunity: {
      ...opportunity,
      validUntil: "2026-09-28T10:05:00+05:30"
    }
  });
  assert(blockerCodes(expired).includes("opportunity_expired"), "Opportunity at its validity cutoff must be expired.");

  const intentExpired = evaluate({
    evaluatedAt: "2026-09-28T10:15:00+05:30",
    opportunity: {
      ...opportunity,
      validUntil: "2026-09-28T10:20:00+05:30"
    },
    marketReference: {
      ...marketReference,
      observedAt: "2026-09-28T10:14:50+05:30"
    },
    marginEstimate: {
      ...marginEstimate,
      observedAt: "2026-09-28T10:14:50+05:30"
    }
  });
  assert(
    blockerCodes(intentExpired).includes("execution_intent_expired"),
    "Execution intent must be expired exactly at its expiresAt boundary."
  );

  const missingBrokerSync = evaluate({
    brokerConnection: {
      ...brokerConnection,
      lastSuccessfulSyncAt: undefined
    }
  });
  assert(
    blockerCodes(missingBrokerSync).includes("broker_connection_sync_missing"),
    "Missing broker sync evidence must block live execution."
  );

  const exactBrokerSyncCutoff = evaluate({
    brokerConnection: {
      ...brokerConnection,
      lastSuccessfulSyncAt: "2026-09-28T10:03:00+05:30"
    }
  });
  assert(
    exactBrokerSyncCutoff.allowed === true,
    "Broker sync evidence exactly at the configured max age should remain valid."
  );

  const staleBrokerSync = evaluate({
    brokerConnection: {
      ...brokerConnection,
      lastSuccessfulSyncAt: "2026-09-28T10:02:59+05:30"
    }
  });
  assert(
    blockerCodes(staleBrokerSync).includes("broker_connection_sync_stale"),
    "Broker sync evidence older than policy maximum must block."
  );

  assertTypeError(
    () =>
      evaluate({
        brokerConnection: {
          ...brokerConnection,
          lastSuccessfulSyncAt: "2026-09-28T10:05:01+05:30"
        }
      }),
    /brokerConnection\.lastSuccessfulSyncAt cannot be later than evaluatedAt/
  );

  const brokerDegraded = evaluate({
    brokerConnection: { ...brokerConnection, status: "degraded" }
  });
  assert(blockerCodes(brokerDegraded).includes("broker_not_active"), "Degraded broker connection must block.");

  const needsReauth = evaluate({
    brokerConnection: { ...brokerConnection, requiresReauthorization: true }
  });
  assert(blockerCodes(needsReauth).includes("broker_reauthorization_required"), "Broker reauthorization requirement must block.");

  const missingCapability = evaluate({
    brokerConnection: {
      ...brokerConnection,
      capabilities: ["read_orders", "market_quotes", "margin_estimate"]
    }
  });
  assert(blockerCodes(missingCapability).includes("order_place_capability_missing"), "Missing order_place capability must block.");

  const marketClosed = evaluate({
    marketReference: { ...marketReference, marketState: "closed" }
  });
  assert(blockerCodes(marketClosed).includes("market_state_not_allowed"), "Disallowed market state must block.");

  const staleQuote = evaluate({
    marketReference: {
      ...marketReference,
      observedAt: "2026-09-28T10:04:29+05:30"
    }
  });
  assert(blockerCodes(staleQuote).includes("market_reference_stale"), "Quote older than policy maximum must block.");

  const quantityExceeded = evaluate({
    policy: { ...policy, maxQuantity: 9 }
  });
  assert(blockerCodes(quantityExceeded).includes("quantity_limit_exceeded"), "Quantity above configured maximum must block.");

  const notionalExceeded = evaluate({
    policy: { ...policy, maxEstimatedNotional: 14999 }
  });
  assert(blockerCodes(notionalExceeded).includes("notional_limit_exceeded"), "Estimated notional above configured maximum must block.");

  const limitIntent = {
    ...intent,
    orderDraft: {
      ...intent.orderDraft,
      orderType: "limit",
      limitPrice: 1700
    }
  };
  const priceDeviation = evaluate({
    intent: limitIntent,
    riskAcknowledgement: {
      ...riskAcknowledgement,
      executionIntentId: limitIntent.id
    }
  });
  assert(blockerCodes(priceDeviation).includes("order_price_deviation_exceeded"), "Excessive explicit order-price deviation must block.");

  const missingRisk = evaluate({ riskAcknowledgement: undefined });
  assert(blockerCodes(missingRisk).includes("risk_acknowledgement_missing"), "Missing risk acknowledgement must block.");

  const missingMargin = evaluate({ marginEstimate: undefined });
  assert(blockerCodes(missingMargin).includes("margin_evidence_missing"), "Required margin evidence must not be silently omitted.");

  const staleMargin = evaluate({
    marginEstimate: {
      ...marginEstimate,
      observedAt: "2026-09-28T10:04:29+05:30"
    }
  });
  assert(blockerCodes(staleMargin).includes("margin_evidence_stale"), "Stale margin evidence must block.");

  const insufficientMargin = evaluate({
    marginEstimate: {
      ...marginEstimate,
      availableAmount: 11999
    }
  });
  assert(blockerCodes(insufficientMargin).includes("insufficient_margin"), "Known insufficient margin must block.");

  const multiple = evaluate({
    opportunity: { ...opportunity, status: "withdrawn" },
    brokerConnection: { ...brokerConnection, status: "degraded" },
    marketReference: { ...marketReference, marketState: "closed" },
    riskAcknowledgement: undefined,
    marginEstimate: undefined
  });
  assert(
    !multiple.allowed && multiple.blockers.length >= 5,
    "Pre-trade evaluation should retain multiple independent blockers for auditability."
  );

  let blockedError = null;
  try {
    pretrade.requirePreTradeSafetyForLiveSubmission({
      intent,
      opportunity: { ...opportunity, status: "withdrawn" },
      brokerConnection,
      providerCode: "upstox",
      marketReference,
      riskAcknowledgement,
      marginEstimate,
      policy,
      evaluatedAt
    });
  } catch (error) {
    blockedError = error;
  }
  assert(blockedError?.name === "PreTradeBlockedError", "Final unsafe decision should throw typed PreTradeBlockedError.");
  assert(blockedError.blockers?.[0]?.code === "opportunity_not_published", "Typed pre-trade error must retain blocker evidence.");

  assertTypeError(
    () => evaluate({
      opportunity: { ...opportunity, versionId: "different-version" }
    }),
    /does not match the execution intent opportunityVersionId/
  );

  assertTypeError(
    () => evaluate({
      opportunity: {
        ...opportunity,
        instrument: { ...opportunity.instrument, instrumentId: "NSE_EQ|OTHER" }
      }
    }),
    /opportunity\.instrument does not match/
  );

  assertTypeError(
    () => evaluate({
      brokerConnection: { ...brokerConnection, id: "different-connection" }
    }),
    /does not match the execution intent brokerConnectionId/
  );

  assertTypeError(
    () => evaluate({
      brokerConnection: { ...brokerConnection, brokerCode: "zerodha_kite" }
    }),
    /brokerCode does not match the requested providerCode/
  );

  assertTypeError(
    () => evaluate({
      marketReference: {
        ...marketReference,
        instrument: { ...marketReference.instrument, instrumentId: "NSE_EQ|OTHER" }
      }
    }),
    /marketReference\.instrument does not match/
  );

  const optionInstrument = {
    market: "NFO",
    symbol: "NIFTY26DEC22000CE",
    instrumentId: "NFO:NIFTY26DEC22000CE",
    optionContract: {
      kind: "option",
      underlying: "NIFTY",
      expiry: "2026-12-31",
      strike: 22000,
      optionSide: "call"
    }
  };
  const optionIntent = {
    ...intent,
    id: "intent-option-001",
    orderDraft: { ...intent.orderDraft, instrument: optionInstrument }
  };
  const optionOpportunity = {
    ...opportunity,
    instrument: optionInstrument
  };
  const optionMarketReference = {
    ...marketReference,
    instrument: optionInstrument
  };
  for (const drift of [
    { expiry: "2027-01-28" },
    { strike: 22100 },
    { optionSide: "put" }
  ]) {
    assertTypeError(
      () => evaluate({
        intent: optionIntent,
        opportunity: optionOpportunity,
        marketReference: {
          ...optionMarketReference,
          instrument: {
            ...optionInstrument,
            optionContract: { ...optionInstrument.optionContract, ...drift }
          }
        },
        riskAcknowledgement: {
          ...riskAcknowledgement,
          executionIntentId: optionIntent.id
        }
      }),
      /marketReference\.instrument does not match/
    );
  }

  assertTypeError(
    () => evaluate({
      riskAcknowledgement: {
        ...riskAcknowledgement,
        userId: "different-user"
      }
    }),
    /does not match the exact intent\/user\/order-draft version/
  );

  assertTypeError(
    () => evaluate({
      marginEstimate: {
        ...marginEstimate,
        brokerConnectionId: "different-connection"
      }
    }),
    /Margin estimate does not match/
  );

  assertTypeError(
    () => evaluate({
      marketReference: {
        ...marketReference,
        observedAt: "2026-09-28T10:05:01+05:30"
      }
    }),
    /cannot be later than evaluatedAt/
  );

  assertTypeError(
    () => evaluate({
      evaluatedAt: "2026-09-28T09:59:59+05:30"
    }),
    /evaluatedAt cannot be earlier than intent\.createdAt/
  );

  assertTypeError(
    () => evaluate({
      intent: {
        ...intent,
        expiresAt: "2026-09-28T10:00:00+05:30"
      }
    }),
    /intent\.expiresAt must be later than intent\.createdAt/
  );

  assertTypeError(
    () => evaluate({
      policy: { ...policy, allowedMarketStates: [] }
    }),
    /must contain at least one state/
  );

  assertTypeError(
    () => pretrade.requirePreTradeSafetyForLiveSubmission({
      intent: { ...intent, status: "confirmed" },
      opportunity,
      brokerConnection,
      providerCode: "upstox",
      marketReference,
      riskAcknowledgement,
      marginEstimate,
      policy,
      evaluatedAt
    }),
    /requires intent status=submitting/
  );

  console.log(
    "Pre-trade safety tests passed: exact option-contract resource binding, intent/opportunity expiry, broker status/sync freshness/capability, quote/market state, quantity/notional/price tolerance, risk acknowledgement and margin evidence verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
