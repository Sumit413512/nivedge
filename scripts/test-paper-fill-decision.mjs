import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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
  join(tmpdir(), "nivedge-paper-fill-decision-")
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
      "src/modules/paper-trading/fill-decision.ts",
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
    `Paper fill decision test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    requireFreshMarketQuote,
    validateMarketQuoteObservation,
    MarketDataFreshnessError
  } = require(join(tempDir, "domain", "market-data.js"));
  const {
    evaluatePaperEntryFill
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "fill-decision.js"
    )
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const freshnessPolicy = {
    policyReference: "paper-quote-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 1000
  };

  const fillPolicy = {
    methodologyVersion: "paper-top-of-book-fill-v1",
    freshnessPolicy
  };

  function requestFor(orderDraft) {
    return preparePaperFollowForMarketData(
      createPaperFollowRequest({
        id: "paper-fill-001",
        userId: "user-001",
        opportunityVersionId: "opportunity-version-001",
        orderDraft: {
          instrument,
          side: "buy",
          quantity: 50,
          orderType: "market",
          productType: "intraday",
          validity: "day",
          ...orderDraft
        },
        createdAt: "2026-10-03T09:15:00+05:30",
        expiresAt: "2026-10-03T15:30:00+05:30"
      }),
      "2026-10-03T09:15:30+05:30"
    );
  }

  function quoteFor(overrides = {}) {
    return validateMarketQuoteObservation({
      instrument,
      sourceReference: "provider-a:nfo:quote:001",
      observedAt: "2026-10-03T09:16:00+05:30",
      receivedAt: "2026-10-03T09:16:00.100+05:30",
      lastPrice: 101,
      bid: 100.9,
      ask: 101.1,
      ...overrides
    });
  }

  function permitFor(quote = quoteFor(), evaluatedAt = "2026-10-03T09:16:00.200+05:30") {
    return requireFreshMarketQuote(
      quote,
      evaluatedAt,
      freshnessPolicy
    );
  }

  const marketBuy = evaluatePaperEntryFill(
    requestFor({}),
    permitFor(),
    fillPolicy
  );
  assert(
    marketBuy.status === "filled" &&
      marketBuy.priceSource === "ask" &&
      marketBuy.evidence.simulatedFillPrice === 101.1 &&
      marketBuy.evidence.quantity === 50 &&
      marketBuy.evidence.marketDataSourceReference ===
        "provider-a:nfo:quote:001",
    "Market buy paper fill must use the fresh observed ask."
  );
  assert(
    marketBuy.evidence.assumptions.some((value) =>
      value.includes("paper-quote-freshness-v1")
    ),
    "Paper fill evidence must retain freshness policy provenance."
  );

  const marketSell = evaluatePaperEntryFill(
    requestFor({ side: "sell" }),
    permitFor(),
    fillPolicy
  );
  assert(
    marketSell.status === "filled" &&
      marketSell.priceSource === "bid" &&
      marketSell.evidence.simulatedFillPrice === 100.9,
    "Market sell paper fill must use the fresh observed bid."
  );

  const buyLimitFilled = evaluatePaperEntryFill(
    requestFor({
      orderType: "limit",
      limitPrice: 101.5
    }),
    permitFor(),
    fillPolicy
  );
  assert(
    buyLimitFilled.status === "filled" &&
      buyLimitFilled.evidence.simulatedFillPrice === 101.1,
    "Buy limit should fill only at the observed ask when ask is inside the limit."
  );

  const buyLimitWaiting = evaluatePaperEntryFill(
    requestFor({
      orderType: "limit",
      limitPrice: 100
    }),
    permitFor(),
    fillPolicy
  );
  assert(
    buyLimitWaiting.status === "waiting" &&
      buyLimitWaiting.reason === "limit_not_reached",
    "Buy limit above no valid crossing must stay waiting."
  );

  const sellLimitFilled = evaluatePaperEntryFill(
    requestFor({
      side: "sell",
      orderType: "limit",
      limitPrice: 100
    }),
    permitFor(),
    fillPolicy
  );
  assert(
    sellLimitFilled.status === "filled" &&
      sellLimitFilled.evidence.simulatedFillPrice === 100.9,
    "Sell limit should fill at bid only when bid satisfies the limit."
  );

  const sellLimitWaiting = evaluatePaperEntryFill(
    requestFor({
      side: "sell",
      orderType: "limit",
      limitPrice: 102
    }),
    permitFor(),
    fillPolicy
  );
  assert(
    sellLimitWaiting.status === "waiting" &&
      sellLimitWaiting.reason === "limit_not_reached",
    "Sell limit below no valid crossing must stay waiting."
  );

  const missingAsk = evaluatePaperEntryFill(
    requestFor({}),
    permitFor(quoteFor({ ask: null })),
    fillPolicy
  );
  assert(
    missingAsk.status === "waiting" &&
      missingAsk.reason === "buy_ask_unavailable",
    "Buy paper fill must wait when ask is unavailable."
  );

  const missingBid = evaluatePaperEntryFill(
    requestFor({ side: "sell" }),
    permitFor(quoteFor({ bid: null })),
    fillPolicy
  );
  assert(
    missingBid.status === "waiting" &&
      missingBid.reason === "sell_bid_unavailable",
    "Sell paper fill must wait when bid is unavailable."
  );

  const stopUnsupported = evaluatePaperEntryFill(
    requestFor({
      orderType: "stop_market",
      triggerPrice: 102
    }),
    permitFor(),
    fillPolicy
  );
  assert(
    stopUnsupported.status === "unsupported" &&
      stopUnsupported.reason ===
        "stop_order_requires_trigger_state",
    "Stop orders must stay unsupported until trigger-state lifecycle is modeled."
  );

  const iocUnsupported = evaluatePaperEntryFill(
    requestFor({ validity: "ioc" }),
    permitFor(),
    fillPolicy
  );
  assert(
    iocUnsupported.status === "unsupported" &&
      iocUnsupported.reason ===
        "ioc_requires_order_lifecycle",
    "IOC must stay unsupported until immediate-cancel lifecycle is modeled."
  );

  const receivedAfterEvaluation = permitFor(
    quoteFor({
      receivedAt: "2026-10-03T09:16:00.300+05:30"
    }),
    "2026-10-03T09:16:00.200+05:30"
  );
  const clockSkewFill = evaluatePaperEntryFill(
    requestFor({}),
    receivedAfterEvaluation,
    fillPolicy
  );
  assert(
    clockSkewFill.status === "filled" &&
      clockSkewFill.evidence.simulatedFillTimestamp ===
        "2026-10-03T09:16:00.300+05:30",
    "Paper fill time must not precede the quote received timestamp."
  );

  assertTypeError(
    () =>
      evaluatePaperEntryFill(
        requestFor({}),
        permitFor(
          quoteFor({
            instrument: {
              ...instrument,
              instrumentId: "NFO:DIFFERENT"
            }
          })
        ),
        fillPolicy
      ),
    /instrument must match/
  );

  const draftRequest = createPaperFollowRequest({
    id: "paper-fill-draft",
    userId: "user-001",
    opportunityVersionId: "opportunity-version-001",
    orderDraft: {
      instrument,
      side: "buy",
      quantity: 50,
      orderType: "market",
      productType: "intraday",
      validity: "day"
    },
    createdAt: "2026-10-03T09:15:00+05:30",
    expiresAt: "2026-10-03T15:30:00+05:30"
  });
  assertTypeError(
    () =>
      evaluatePaperEntryFill(
        draftRequest,
        permitFor(),
        fillPolicy
      ),
    /requires paper follow status=awaiting_market_data/
  );

  assertTypeError(
    () =>
      evaluatePaperEntryFill(
        requestFor({}),
        {
          ...permitFor(),
          ageMs: 999
        },
        fillPolicy
      ),
    /does not match the required freshness policy/
  );

  let staleError = null;
  try {
    evaluatePaperEntryFill(
      requestFor({}),
      {
        ...permitFor(),
        quote: quoteFor({
          observedAt: "2026-10-03T09:15:50+05:30",
          receivedAt: "2026-10-03T09:15:50.100+05:30"
        })
      },
      fillPolicy
    );
  } catch (error) {
    staleError = error;
  }
  assert(
    staleError instanceof MarketDataFreshnessError &&
      staleError.code === "market_data_stale",
    "Forged stale permit must fail through the typed freshness boundary."
  );

  assertTypeError(
    () =>
      evaluatePaperEntryFill(
        requestFor({}),
        permitFor(
          quoteFor({
            observedAt: "2026-10-03T09:14:59.900+05:30",
            receivedAt: "2026-10-03T09:15:00.010+05:30"
          }),
          "2026-10-03T09:15:00.100+05:30"
        ),
        fillPolicy
      ),
    /quote observation must occur inside/
  );

  const source = readFileSync(
    "src/modules/paper-trading/fill-decision.ts",
    "utf8"
  );
  for (const forbidden of [
    "Date.now",
    "Math.random",
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "setTimeout(",
    "setInterval("
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper fill decision must not activate hidden runtime behavior: ${forbidden}`
    );
  }

  console.log(
    "Paper fill decision tests passed: fresh-policy binding, top-of-book pricing, market/limit semantics, wait states, unsupported stop/IOC states, request-window chronology and no hidden execution behavior verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
