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
  join(tmpdir(), "nivedge-paper-exit-fill-")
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
      "src/modules/paper-trading/exit-fill-decision.ts",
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
    `Paper exit fill test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    createPaperTradePlan,
    openPaperPosition,
    closePaperPosition
  } = require(join(tempDir, "domain", "paper-trading.js"));
  const {
    requireFreshMarketQuote,
    validateMarketQuoteObservation,
    MarketDataFreshnessError
  } = require(join(tempDir, "domain", "market-data.js"));
  const {
    evaluatePaperExitFill
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "exit-fill-decision.js"
    )
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const freshnessPolicy = {
    policyReference: "paper-exit-quote-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 1000
  };

  const exitPolicy = {
    methodologyVersion: "paper-exit-top-of-book-v1",
    freshnessPolicy
  };

  function openPosition({
    side = "buy",
    entryPrice = 100,
    stopLoss = side === "buy" ? 95 : 105,
    target = side === "buy" ? 110 : 90,
    positionId = side === "buy" ? "paper-long-001" : "paper-short-001"
  } = {}) {
    const draft = createPaperFollowRequest({
      id: `request-${positionId}`,
      userId: "user-001",
      opportunityVersionId: `opportunity-${positionId}`,
      orderDraft: {
        instrument,
        side,
        quantity: 50,
        orderType: "market",
        productType: "intraday",
        validity: "day"
      },
      createdAt: "2026-10-03T09:15:00+05:30",
      expiresAt: "2026-10-03T15:30:00+05:30"
    });
    const request = preparePaperFollowForMarketData(
      draft,
      "2026-10-03T09:15:30+05:30"
    );
    const entryEvidence = createPaperFillEvidence({
      paperFollowRequestId: request.id,
      executionMode: "paper",
      methodologyVersion: "paper-entry-v1",
      marketDataSourceReference: "fixture:entry",
      referenceTimestamp: "2026-10-03T09:16:00+05:30",
      simulatedFillTimestamp: "2026-10-03T09:16:00.200+05:30",
      simulatedFillPrice: entryPrice,
      quantity: 50,
      assumptions: ["Fixture entry fill."]
    });
    const plan = createPaperTradePlan({
      opportunityVersionId: request.opportunityVersionId,
      direction: side === "buy" ? "long" : "short",
      quantity: 50,
      intendedEntry: entryPrice,
      stopLoss,
      target
    });
    return openPaperPosition({
      id: positionId,
      request,
      plan,
      entryEvidence
    });
  }

  function quoteFor(overrides = {}) {
    return validateMarketQuoteObservation({
      instrument,
      sourceReference: "provider-a:nfo:quote:exit-001",
      observedAt: "2026-10-03T09:20:00+05:30",
      receivedAt: "2026-10-03T09:20:00.100+05:30",
      lastPrice: 102,
      bid: 101.9,
      ask: 102.1,
      ...overrides
    });
  }

  function permitFor(
    quote = quoteFor(),
    evaluatedAt = "2026-10-03T09:20:00.200+05:30"
  ) {
    return requireFreshMarketQuote(
      quote,
      evaluatedAt,
      freshnessPolicy
    );
  }

  const longOpened = openPosition();
  const longManual = evaluatePaperExitFill(
    longOpened.position,
    permitFor(),
    "manual",
    exitPolicy
  );
  assert(
    longManual.status === "filled" &&
      longManual.priceSource === "bid" &&
      longManual.evidence.simulatedFillPrice === 101.9 &&
      longManual.evidence.quantity === 50,
    "Long manual exit must use the fresh observed bid."
  );

  const shortOpened = openPosition({ side: "sell" });
  const shortManual = evaluatePaperExitFill(
    shortOpened.position,
    permitFor(),
    "manual",
    exitPolicy
  );
  assert(
    shortManual.status === "filled" &&
      shortManual.priceSource === "ask" &&
      shortManual.evidence.simulatedFillPrice === 102.1,
    "Short manual exit must use the fresh observed ask."
  );

  const stopWaiting = evaluatePaperExitFill(
    longOpened.position,
    permitFor(quoteFor({ lastPrice: 96 })),
    "stop_loss",
    exitPolicy
  );
  assert(
    stopWaiting.status === "waiting" &&
      stopWaiting.reason === "stop_loss_not_reached",
    "Long stop-loss exit must wait until the fresh last price reaches the stop."
  );

  const stopFilled = evaluatePaperExitFill(
    longOpened.position,
    permitFor(
      quoteFor({
        lastPrice: 94.5,
        bid: 94.4,
        ask: 94.6
      })
    ),
    "stop_loss",
    exitPolicy
  );
  assert(
    stopFilled.status === "filled" &&
      stopFilled.evidence.simulatedFillPrice === 94.4,
    "Triggered long stop-loss exit must fill at the observed bid, not the trigger price."
  );

  const targetWaiting = evaluatePaperExitFill(
    longOpened.position,
    permitFor(quoteFor({ lastPrice: 109 })),
    "target",
    exitPolicy
  );
  assert(
    targetWaiting.status === "waiting" &&
      targetWaiting.reason === "target_not_reached",
    "Long target exit must wait until the target is reached."
  );

  const targetFilled = evaluatePaperExitFill(
    longOpened.position,
    permitFor(
      quoteFor({
        lastPrice: 110.5,
        bid: 110.4,
        ask: 110.6
      })
    ),
    "target",
    exitPolicy
  );
  assert(
    targetFilled.status === "filled" &&
      targetFilled.evidence.simulatedFillPrice === 110.4,
    "Triggered long target exit must use the observed bid."
  );

  const shortStopFilled = evaluatePaperExitFill(
    shortOpened.position,
    permitFor(
      quoteFor({
        lastPrice: 105.5,
        bid: 105.4,
        ask: 105.6
      })
    ),
    "stop_loss",
    exitPolicy
  );
  assert(
    shortStopFilled.status === "filled" &&
      shortStopFilled.evidence.simulatedFillPrice === 105.6,
    "Triggered short stop-loss exit must use the observed ask."
  );

  const shortTargetFilled = evaluatePaperExitFill(
    shortOpened.position,
    permitFor(
      quoteFor({
        lastPrice: 89.5,
        bid: 89.4,
        ask: 89.6
      })
    ),
    "target",
    exitPolicy
  );
  assert(
    shortTargetFilled.status === "filled" &&
      shortTargetFilled.evidence.simulatedFillPrice === 89.6,
    "Triggered short target exit must use the observed ask."
  );

  const missingBid = evaluatePaperExitFill(
    longOpened.position,
    permitFor(quoteFor({ bid: null })),
    "manual",
    exitPolicy
  );
  assert(
    missingBid.status === "waiting" &&
      missingBid.reason === "long_bid_unavailable",
    "Long exit must wait when bid is unavailable."
  );

  const missingAsk = evaluatePaperExitFill(
    shortOpened.position,
    permitFor(quoteFor({ ask: null })),
    "manual",
    exitPolicy
  );
  assert(
    missingAsk.status === "waiting" &&
      missingAsk.reason === "short_ask_unavailable",
    "Short exit must wait when ask is unavailable."
  );

  const noTarget = openPosition({
    target: null,
    positionId: "paper-no-target"
  });
  const targetUnsupported = evaluatePaperExitFill(
    noTarget.position,
    permitFor(),
    "target",
    exitPolicy
  );
  assert(
    targetUnsupported.status === "unsupported" &&
      targetUnsupported.reason === "target_not_configured",
    "Target exit must be unsupported when no target exists."
  );

  assertTypeError(
    () =>
      evaluatePaperExitFill(
        longOpened.position,
        permitFor(
          quoteFor({
            instrument: {
              ...instrument,
              instrumentId: "NFO:DIFFERENT"
            }
          })
        ),
        "manual",
        exitPolicy
      ),
    /instrument must match/
  );

  assertTypeError(
    () =>
      evaluatePaperExitFill(
        longOpened.position,
        permitFor(
          quoteFor({
            observedAt: "2026-10-03T09:15:59+05:30",
            receivedAt: "2026-10-03T09:16:00.050+05:30"
          }),
          "2026-10-03T09:16:00.100+05:30"
        ),
        "manual",
        exitPolicy
      ),
    /cannot predate position.openedAt/
  );

  assertTypeError(
    () =>
      evaluatePaperExitFill(
        longOpened.position,
        {
          ...permitFor(),
          ageMs: 999
        },
        "manual",
        exitPolicy
      ),
    /does not match the required freshness policy/
  );

  let staleError = null;
  try {
    evaluatePaperExitFill(
      longOpened.position,
      {
        ...permitFor(),
        quote: quoteFor({
          observedAt: "2026-10-03T09:19:50+05:30",
          receivedAt: "2026-10-03T09:19:50.100+05:30"
        })
      },
      "manual",
      exitPolicy
    );
  } catch (error) {
    staleError = error;
  }
  assert(
    staleError instanceof MarketDataFreshnessError &&
      staleError.code === "market_data_stale",
    "Actually stale quote data must fail through the typed freshness boundary."
  );

  const closed = closePaperPosition({
    request: longOpened.request,
    position: longOpened.position,
    exitEvidence: longManual.evidence,
    exitReason: "manual"
  });
  assertTypeError(
    () =>
      evaluatePaperExitFill(
        closed.position,
        permitFor(),
        "manual",
        exitPolicy
      ),
    /requires an open paper position/
  );

  assert(
    longManual.evidence.assumptions.some((value) =>
      value.includes("paper-exit-quote-freshness-v1")
    ) &&
      longManual.evidence.assumptions.some((value) =>
        value.includes("manual")
      ),
    "Exit fill evidence must retain freshness policy and exit-reason assumptions."
  );

  assertTypeError(
    () =>
      evaluatePaperExitFill(
        longOpened.position,
        permitFor(),
        "invalid_exit_reason",
        exitPolicy
      ),
    /exitReason is not supported/
  );

  const source = readFileSync(
    "src/modules/paper-trading/exit-fill-decision.ts",
    "utf8"
  );
  for (const forbidden of [
    "Date.now",
    "Math.random",
    "fetch(",
    "readQuote(",
    "compareAndSet(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "setTimeout(",
    "setInterval("
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper exit fill policy must remain pure and side-effect free: ${forbidden}`
    );
  }

  console.log(
    "Paper exit fill tests passed: long/short top-of-book exit pricing, stop/target trigger gating, missing-side wait states, freshness/instrument/chronology checks and non-persistence boundaries verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
