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

function blockerCodes(evaluation) {
  return evaluation.allowed
    ? []
    : evaluation.blockers.map((blocker) => blocker.code);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-provider-order-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/provider-order-compatibility.ts",
      "src/modules/brokers/provider-policy.ts",
      "--rootDir",
      "src",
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
    `Provider compatibility compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const compatibility = require(
    join(tempDir, "domain", "provider-order-compatibility.js")
  );
  const providerPolicy = require(
    join(tempDir, "modules", "brokers", "provider-policy.js")
  );

  const evaluatedAt = "2026-09-30T10:05:00+05:30";

  function intent(overrides = {}) {
    return {
      id: "intent-compat-001",
      userId: "user-001",
      brokerConnectionId: "broker-001",
      opportunityVersionId: "opp-v1",
      status: "submitting",
      orderDraft: {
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
        limitPrice: 1500,
        ...overrides.orderDraft
      },
      orderDraftVersion: 3,
      createdAt: "2026-09-30T10:00:00+05:30",
      expiresAt: "2026-09-30T10:15:00+05:30",
      ...Object.fromEntries(
        Object.entries(overrides).filter(([key]) => key !== "orderDraft")
      )
    };
  }

  function defaultEvidence(providerCode, currentIntent) {
    const order = currentIntent.orderDraft;
    const marketCode =
      providerCode === "zerodha_kite"
        ? order.instrument.market
        : providerCode === "dhanhq_partner"
          ? ({
              NSE: "NSE_EQ",
              BSE: "BSE_EQ",
              NFO: "NSE_FNO",
              BFO: "BSE_FNO",
              MCX: "MCX_COMM"
            })[order.instrument.market]
          : undefined;

    const policy = providerPolicy.getProviderOrderCompatibilityPolicy(providerCode);
    const orderTypeCode = policy.orderTypeCodes[order.orderType];
    const productCode =
      policy.productCodesByMarket[order.productType]?.[order.instrument.market];

    return {
      providerCode,
      canonicalInstrumentId: order.instrument.instrumentId,
      providerInstrumentReference: order.instrument.brokerInstrumentId,
      ...(marketCode === undefined ? {} : { providerMarketCode: marketCode }),
      observedAt: "2026-09-30T10:04:30+05:30",
      validUntil: "2026-09-30T15:30:00+05:30",
      sourceReference: `provider-instrument-master:${providerCode}:2026-09-30`,
      quantityStep: 1,
      tickSize: 0.05,
      allowedProviderOrderTypeCodes:
        orderTypeCode === undefined ? [] : [orderTypeCode],
      allowedProviderProductCodes:
        productCode === undefined ? [] : [productCode]
    };
  }

  function evaluate(
    providerCode,
    intentOverrides = {},
    options = {}
  ) {
    const currentIntent = intent(intentOverrides);
    const policy =
      options.policy ??
      providerPolicy.getProviderOrderCompatibilityPolicy(providerCode);
    const instrumentEvidence =
      options.instrumentEvidence === null
        ? undefined
        : {
            ...defaultEvidence(providerCode, currentIntent),
            ...(options.instrumentEvidence ?? {})
          };

    return compatibility.evaluateProviderOrderCompatibility({
      intent: currentIntent,
      providerCode,
      policy,
      instrumentEvidence,
      evaluatedAt: options.evaluatedAt ?? evaluatedAt
    });
  }

  const upstox = evaluate("upstox");
  assert(upstox.allowed === true, "Reviewed Upstox limit order should encode.");
  assert(
    upstox.providerOrderTypeCode === "LIMIT" &&
      upstox.providerProductCode === "D" &&
      upstox.providerValidityCode === "DAY" &&
      upstox.providerInstrumentReference === "NSE_EQ|INE009A01021" &&
      upstox.providerMarketCode === undefined &&
      upstox.instrumentEvidenceReference ===
        "provider-instrument-master:upstox:2026-09-30" &&
      upstox.quantityStep === 1 &&
      upstox.tickSize === 0.05,
    "Upstox permit must retain exact mapping and provider-instrument evidence."
  );

  const upstoxAgain = evaluate("upstox");
  assert(
    upstoxAgain.allowed === true &&
      upstoxAgain.compatibilityReference === upstox.compatibilityReference,
    "Provider compatibility reference must be deterministic for identical evidence."
  );

  const changedEvidence = evaluate("upstox", {}, {
    instrumentEvidence: {
      sourceReference: "provider-instrument-master:upstox:2026-09-30:refresh-2"
    }
  });
  assert(
    changedEvidence.allowed === true &&
      changedEvidence.compatibilityReference !== upstox.compatibilityReference,
    "Compatibility reference must bind instrument evidence provenance."
  );

  const missingEvidence = evaluate("upstox", {}, { instrumentEvidence: null });
  assert(
    blockerCodes(missingEvidence).includes("provider_instrument_evidence_missing"),
    "Missing provider instrument evidence must block."
  );

  const expiredEvidence = evaluate("upstox", {}, {
    instrumentEvidence: { validUntil: evaluatedAt }
  });
  assert(
    blockerCodes(expiredEvidence).includes("provider_instrument_evidence_expired"),
    "Provider instrument evidence expires exactly at validUntil."
  );

  assertTypeError(
    () =>
      evaluate("upstox", {}, {
        instrumentEvidence: {
          observedAt: "2026-09-30T10:05:01+05:30"
        }
      }),
    /instrumentEvidence\.observedAt cannot be later than evaluatedAt/
  );

  assertTypeError(
    () =>
      evaluate("upstox", {}, {
        instrumentEvidence: {
          canonicalInstrumentId: "wrong-canonical-id"
        }
      }),
    /does not match the canonical instrumentId/
  );

  assertTypeError(
    () =>
      evaluate("upstox", {}, {
        instrumentEvidence: {
          providerInstrumentReference: "wrong-provider-id"
        }
      }),
    /does not match order\.instrument\.brokerInstrumentId/
  );

  const quantityMismatch = evaluate(
    "upstox",
    { orderDraft: { quantity: 10 } },
    { instrumentEvidence: { quantityStep: 3 } }
  );
  assert(
    blockerCodes(quantityMismatch).includes("provider_quantity_step_mismatch"),
    "Quantity not divisible by provider quantity step/lot must block."
  );

  const missingTick = evaluate("upstox", {}, {
    instrumentEvidence: { tickSize: undefined }
  });
  assert(
    blockerCodes(missingTick).includes("provider_tick_size_missing"),
    "Price-bearing orders require tick-size evidence."
  );

  const limitTickMismatch = evaluate(
    "upstox",
    { orderDraft: { limitPrice: 1500.03 } },
    { instrumentEvidence: { tickSize: 0.05 } }
  );
  assert(
    blockerCodes(limitTickMismatch).includes(
      "provider_limit_price_tick_mismatch"
    ),
    "Limit price must align to provider tick size."
  );

  const stopTickMismatch = evaluate(
    "upstox",
    {
      orderDraft: {
        orderType: "stop_limit",
        limitPrice: 1499.95,
        triggerPrice: 1499.93
      }
    },
    {
      instrumentEvidence: {
        tickSize: 0.05,
        allowedProviderOrderTypeCodes: ["SL"]
      }
    }
  );
  assert(
    blockerCodes(stopTickMismatch).includes(
      "provider_trigger_price_tick_mismatch"
    ),
    "Trigger price must align to provider tick size."
  );

  const disallowedProduct = evaluate("upstox", {}, {
    instrumentEvidence: { allowedProviderProductCodes: ["I"] }
  });
  assert(
    blockerCodes(disallowedProduct).includes(
      "provider_product_not_allowed_for_instrument"
    ),
    "Instrument evidence must authorize the exact provider product."
  );

  const disallowedOrderType = evaluate("upstox", {}, {
    instrumentEvidence: { allowedProviderOrderTypeCodes: ["SL"] }
  });
  assert(
    blockerCodes(disallowedOrderType).includes(
      "provider_order_type_not_allowed_for_instrument"
    ),
    "Instrument evidence must authorize the exact provider order type."
  );

  const upstoxIoc = evaluate("upstox", {
    orderDraft: { validity: "ioc" }
  });
  assert(
    upstoxIoc.allowed === true &&
      upstoxIoc.providerValidityCode === "IOC",
    "Upstox IOC validity must map explicitly."
  );

  const upstoxMarket = evaluate("upstox", {
    orderDraft: {
      orderType: "market",
      limitPrice: undefined
    }
  });
  assert(
    blockerCodes(upstoxMarket).includes(
      "provider_order_type_not_live_enabled"
    ),
    "Market orders remain blocked until provider market-protection semantics are modeled."
  );

  const missingInstrument = evaluate(
    "upstox",
    {
      orderDraft: {
        instrument: {
          market: "NSE",
          symbol: "INFY",
          instrumentId: "NSE_EQ|INE009A01021"
        }
      }
    },
    {
      instrumentEvidence: {
        providerInstrumentReference: "NSE_EQ|INE009A01021"
      }
    }
  );
  assert(
    blockerCodes(missingInstrument).includes(
      "provider_instrument_reference_missing"
    ),
    "Missing provider instrument reference must block live compatibility."
  );

  for (const productType of ["margin", "other"]) {
    const ambiguousProduct = evaluate("upstox", {
      orderDraft: { productType }
    });
    assert(
      blockerCodes(ambiguousProduct).includes(
        "provider_product_mapping_missing"
      ),
      `Canonical ${productType} must not be guessed into a provider product code.`
    );
  }

  const zerodha = evaluate("zerodha_kite", {
    orderDraft: {
      instrument: {
        market: "NSE",
        symbol: "INFY",
        instrumentId: "canonical-INFY",
        brokerInstrumentId: "INFY"
      }
    }
  });
  assert(
    zerodha.allowed === true &&
      zerodha.providerMarketCode === "NSE" &&
      zerodha.providerProductCode === "CNC" &&
      zerodha.providerOrderTypeCode === "LIMIT",
    "Zerodha equity delivery limit order should encode as NSE/CNC/LIMIT."
  );

  assertTypeError(
    () =>
      evaluate(
        "zerodha_kite",
        {
          orderDraft: {
            instrument: {
              market: "NSE",
              symbol: "INFY",
              instrumentId: "canonical-INFY",
              brokerInstrumentId: "INFY"
            }
          }
        },
        { instrumentEvidence: { providerMarketCode: "BSE" } }
      ),
    /market code does not match reviewed provider mapping/
  );

  const zerodhaDerivativeDelivery = evaluate("zerodha_kite", {
    orderDraft: {
      instrument: {
        market: "NFO",
        symbol: "NIFTY26OCTFUT",
        instrumentId: "canonical-nifty-fut",
        brokerInstrumentId: "NIFTY26OCTFUT"
      },
      productType: "delivery"
    }
  });
  assert(
    blockerCodes(zerodhaDerivativeDelivery).includes(
      "provider_product_mapping_missing"
    ),
    "Zerodha derivative carry-forward must not be guessed from canonical delivery."
  );

  const zerodhaBfo = evaluate("zerodha_kite", {
    orderDraft: {
      instrument: {
        market: "BFO",
        symbol: "SENSEX26OCTFUT",
        instrumentId: "canonical-sensex-fut",
        brokerInstrumentId: "SENSEX26OCTFUT"
      },
      productType: "intraday"
    }
  });
  assert(
    blockerCodes(zerodhaBfo).includes("provider_market_mapping_missing"),
    "Unverified Zerodha BFO mapping must fail closed."
  );

  const dhan = evaluate("dhanhq_partner", {
    orderDraft: {
      instrument: {
        market: "NFO",
        symbol: "NIFTY26OCTFUT",
        instrumentId: "canonical-nifty-fut",
        brokerInstrumentId: "12345"
      },
      productType: "intraday"
    }
  });
  assert(
    dhan.allowed === true &&
      dhan.providerMarketCode === "NSE_FNO" &&
      dhan.providerProductCode === "INTRADAY" &&
      dhan.providerInstrumentReference === "12345",
    "Dhan NFO intraday order should retain explicit NSE_FNO/securityId mapping."
  );

  const dhanCurrency = evaluate("dhanhq_partner", {
    orderDraft: {
      instrument: {
        market: "CDS",
        symbol: "USDINR",
        instrumentId: "canonical-usdinr",
        brokerInstrumentId: "67890"
      },
      productType: "intraday"
    }
  });
  assert(
    blockerCodes(dhanCurrency).includes("provider_market_mapping_missing"),
    "Dhan CDS must remain blocked because canonical CDS does not distinguish NSE/BSE currency."
  );

  const dhanStopLimit = evaluate(
    "dhanhq_partner",
    {
      orderDraft: {
        instrument: {
          market: "NSE",
          symbol: "INFY",
          instrumentId: "canonical-INFY",
          brokerInstrumentId: "11536"
        },
        orderType: "stop_limit",
        limitPrice: 1498,
        triggerPrice: 1499
      }
    },
    {
      instrumentEvidence: {
        allowedProviderOrderTypeCodes: ["STOP_LOSS"]
      }
    }
  );
  assert(
    dhanStopLimit.allowed === true &&
      dhanStopLimit.providerOrderTypeCode === "STOP_LOSS",
    "Dhan stop-limit order must map explicitly to STOP_LOSS."
  );

  assertTypeError(
    () =>
      compatibility.evaluateProviderOrderCompatibility({
        intent: intent(),
        providerCode: "upstox",
        policy: providerPolicy.getProviderOrderCompatibilityPolicy(
          "zerodha_kite"
        ),
        instrumentEvidence: defaultEvidence("upstox", intent()),
        evaluatedAt
      }),
    /policy does not match providerCode/
  );

  assertTypeError(
    () =>
      compatibility.evaluateProviderOrderCompatibility({
        intent: intent(),
        providerCode: "upstox",
        policy: {
          ...providerPolicy.getProviderOrderCompatibilityPolicy("upstox"),
          orderTypeCodes: {
            ...providerPolicy.getProviderOrderCompatibilityPolicy("upstox")
              .orderTypeCodes,
            limit: "   "
          }
        },
        instrumentEvidence: defaultEvidence("upstox", intent()),
        evaluatedAt
      }),
    /policy\.orderTypeCodes\.limit is required/
  );

  assertTypeError(
    () =>
      compatibility.evaluateProviderOrderCompatibility({
        intent: intent(),
        providerCode: "upstox",
        policy: providerPolicy.getProviderOrderCompatibilityPolicy("upstox"),
        instrumentEvidence: defaultEvidence("upstox", intent()),
        evaluatedAt: "2026-09-30T10:15:00+05:30"
      }),
    /evaluatedAt must be earlier than intent\.expiresAt/
  );

  assertTypeError(
    () =>
      compatibility.requireProviderOrderCompatibilityForLiveSubmission({
        intent: intent({ status: "confirmed" }),
        providerCode: "upstox",
        policy: providerPolicy.getProviderOrderCompatibilityPolicy("upstox"),
        instrumentEvidence: defaultEvidence(
          "upstox",
          intent({ status: "confirmed" })
        ),
        evaluatedAt
      }),
    /requires intent status=submitting/
  );

  let blockedError = null;
  try {
    const currentIntent = intent({ orderDraft: { productType: "margin" } });
    compatibility.requireProviderOrderCompatibilityForLiveSubmission({
      intent: currentIntent,
      providerCode: "upstox",
      policy: providerPolicy.getProviderOrderCompatibilityPolicy("upstox"),
      instrumentEvidence: defaultEvidence("upstox", currentIntent),
      evaluatedAt
    });
  } catch (error) {
    blockedError = error;
  }

  assert(
    blockedError?.name === "ProviderOrderIncompatibleError" &&
      blockedError.blockers?.some(
        (blocker) => blocker.code === "provider_product_mapping_missing"
      ),
    "Final compatibility boundary must expose typed provider-order blockers."
  );

  console.log(
    "Provider order compatibility tests passed: reviewed provider mappings, instrument provenance/freshness, product/order eligibility, quantity-step and tick-size safety verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
