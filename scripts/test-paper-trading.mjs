import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertClose(actual, expected, tolerance, message) {
  assert(
    Math.abs(actual - expected) <= tolerance,
    `${message}: expected ${expected}, received ${actual}`
  );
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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-paper-trading-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/paper-trading.ts",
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
    `Paper trading test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    createPaperFillEvidence
  } = require(join(tempDir, "paper-follow.js"));
  const {
    createPaperTradePlan,
    createPaperMarkEvidence,
    openPaperPosition,
    markPaperPosition,
    closePaperPosition
  } = require(join(tempDir, "paper-trading.js"));

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE",
    optionContract: {
      kind: "option",
      underlying: "NIFTY",
      expiry: "2026-10-29",
      strike: 22000,
      optionSide: "call"
    }
  };

  const draftRequest = createPaperFollowRequest({
    id: "paper-follow-001",
    userId: "user-001",
    opportunityVersionId: "opportunity-version-001",
    orderDraft: {
      instrument,
      side: "buy",
      quantity: 50,
      orderType: "limit",
      productType: "intraday",
      validity: "day",
      limitPrice: 100
    },
    createdAt: "2026-10-03T09:15:00+05:30",
    expiresAt: "2026-10-03T15:30:00+05:30"
  });

  assert(draftRequest.status === "draft", "New paper follow request must start in draft.");
  assert(draftRequest.orderDraft.quantity === 50, "Canonical paper quantity changed unexpectedly.");

  const awaitingRequest = preparePaperFollowForMarketData(
    draftRequest,
    "2026-10-03T09:16:00+05:30"
  );
  assert(
    awaitingRequest.status === "awaiting_market_data",
    "Paper follow must explicitly wait for market data before a simulated fill."
  );

  const longPlan = createPaperTradePlan({
    opportunityVersionId: awaitingRequest.opportunityVersionId,
    direction: "long",
    quantity: 50,
    intendedEntry: 100,
    stopLoss: 95,
    target: 110
  });

  assert(longPlan.notional === 5000, "Long plan notional mismatch.");
  assert(longPlan.riskPerUnit === 5, "Long plan risk per unit mismatch.");
  assert(longPlan.riskAmount === 250, "Long plan risk amount mismatch.");
  assert(longPlan.rewardAmount === 500, "Long plan reward amount mismatch.");
  assert(longPlan.riskReward === 2, "Long plan risk/reward mismatch.");

  const entryEvidence = createPaperFillEvidence({
    paperFollowRequestId: awaitingRequest.id,
    executionMode: "paper",
    methodologyVersion: "paper-fill-v1",
    marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
    referenceTimestamp: "2026-10-03T09:16:00+05:30",
    simulatedFillTimestamp: "2026-10-03T09:16:01+05:30",
    simulatedFillPrice: 101,
    quantity: 50,
    assumptions: ["No hidden liquidity model."]
  });

  const opened = openPaperPosition({
    id: "paper-position-001",
    request: awaitingRequest,
    plan: longPlan,
    entryEvidence
  });

  assert(opened.request.status === "active", "Opening a paper position must activate the request.");
  assert(opened.position.status === "open", "Paper position should be open.");
  assert(opened.position.entryPrice === 101, "Paper position must use simulated fill price, not intended entry.");

  const mark = markPaperPosition(
    opened.position,
    createPaperMarkEvidence({
      positionId: opened.position.id,
      methodologyVersion: "paper-mark-v1",
      marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
      markedAt: "2026-10-03T09:20:00+05:30",
      markPrice: 104
    })
  );

  assert(mark.exitTrigger === "none", "Ordinary mark should not trigger stop or target.");
  assert(mark.unrealizedPnl === 150, "Long unrealized P&L mismatch.");
  assertClose(
    mark.unrealizedReturnPct,
    (150 / 5050) * 100,
    1e-12,
    "Long unrealized return mismatch"
  );

  const targetMark = markPaperPosition(opened.position, {
    positionId: opened.position.id,
    methodologyVersion: "paper-mark-v1",
    marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
    markedAt: "2026-10-03T09:21:00+05:30",
    markPrice: 111
  });
  assert(targetMark.exitTrigger === "target", "Long target trigger was not detected.");

  const stopMark = markPaperPosition(opened.position, {
    positionId: opened.position.id,
    methodologyVersion: "paper-mark-v1",
    marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
    markedAt: "2026-10-03T09:22:00+05:30",
    markPrice: 94
  });
  assert(stopMark.exitTrigger === "stop_loss", "Long stop-loss trigger was not detected.");

  const exitEvidence = createPaperFillEvidence({
    paperFollowRequestId: opened.request.id,
    executionMode: "paper",
    methodologyVersion: "paper-exit-fill-v1",
    marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
    referenceTimestamp: "2026-10-03T09:29:59+05:30",
    simulatedFillTimestamp: "2026-10-03T09:30:00+05:30",
    simulatedFillPrice: 109,
    quantity: 50,
    assumptions: ["Full-position exit only in MVP domain."]
  });

  const closed = closePaperPosition({
    request: opened.request,
    position: opened.position,
    exitEvidence,
    exitReason: "manual"
  });

  assert(closed.request.status === "completed", "Closing the paper position must complete the request.");
  assert(closed.position.status === "closed", "Closed paper position status mismatch.");
  assert(closed.position.realizedPnl === 400, "Long realized P&L mismatch.");
  assertClose(
    closed.position.realizedReturnPct,
    (400 / 5050) * 100,
    1e-12,
    "Long realized return mismatch"
  );

  const shortRequest = preparePaperFollowForMarketData(
    createPaperFollowRequest({
      id: "paper-follow-002",
      userId: "user-001",
      opportunityVersionId: "opportunity-version-002",
      orderDraft: {
        instrument: {
          market: "NFO",
          symbol: "NIFTY26OCT22000PE",
          instrumentId: "NFO:NIFTY26OCT22000PE"
        },
        side: "sell",
        quantity: 25,
        orderType: "limit",
        productType: "intraday",
        validity: "day",
        limitPrice: 200
      },
      createdAt: "2026-10-03T10:00:00+05:30",
      expiresAt: "2026-10-03T15:30:00+05:30"
    }),
    "2026-10-03T10:00:30+05:30"
  );

  const shortPlan = createPaperTradePlan({
    opportunityVersionId: shortRequest.opportunityVersionId,
    direction: "short",
    quantity: 25,
    intendedEntry: 200,
    stopLoss: 210,
    target: 180
  });

  const shortOpened = openPaperPosition({
    id: "paper-position-002",
    request: shortRequest,
    plan: shortPlan,
    entryEvidence: createPaperFillEvidence({
      paperFollowRequestId: shortRequest.id,
      executionMode: "paper",
      methodologyVersion: "paper-fill-v1",
      marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
      referenceTimestamp: "2026-10-03T10:01:00+05:30",
      simulatedFillTimestamp: "2026-10-03T10:01:01+05:30",
      simulatedFillPrice: 199,
      quantity: 25,
      assumptions: ["Short paper fill test."]
    })
  });

  const shortMark = markPaperPosition(shortOpened.position, {
    positionId: shortOpened.position.id,
    methodologyVersion: "paper-mark-v1",
    marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
    markedAt: "2026-10-03T10:05:00+05:30",
    markPrice: 190
  });
  assert(shortMark.unrealizedPnl === 225, "Short unrealized P&L mismatch.");

  assertTypeError(
    () =>
      createPaperTradePlan({
        opportunityVersionId: "opportunity-version-003",
        direction: "long",
        quantity: 1,
        intendedEntry: 100,
        stopLoss: 101,
        target: 110
      }),
    /stopLoss below intendedEntry/
  );

  assertTypeError(
    () =>
      openPaperPosition({
        id: "paper-position-invalid-status",
        request: draftRequest,
        plan: longPlan,
        entryEvidence
      }),
    /awaiting_market_data/
  );

  assertTypeError(
    () =>
      createPaperFillEvidence({
        ...entryEvidence,
        referenceTimestamp: "2026-10-03T09:17:00+05:30",
        simulatedFillTimestamp: "2026-10-03T09:16:59+05:30"
      }),
    /cannot be earlier than referenceTimestamp/
  );

  assertTypeError(
    () =>
      createPaperFillEvidence({
        ...entryEvidence,
        quantity: 1.5
      }),
    /positive safe integer/
  );

  assertTypeError(
    () =>
      markPaperPosition(opened.position, {
        positionId: opened.position.id,
        methodologyVersion: "paper-mark-v1",
        marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
        markedAt: "2026-10-03T09:15:59+05:30",
        markPrice: 102
      }),
    /cannot be earlier/
  );

  assertTypeError(
    () =>
      markPaperPosition(closed.position, {
        positionId: closed.position.id,
        methodologyVersion: "paper-mark-v1",
        marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
        markedAt: "2026-10-03T09:31:00+05:30",
        markPrice: 110
      }),
    /must be open/
  );

  assertTypeError(
    () =>
      openPaperPosition({
        id: "paper-position-stale-reference",
        request: awaitingRequest,
        plan: longPlan,
        entryEvidence: createPaperFillEvidence({
          ...entryEvidence,
          referenceTimestamp: "2026-10-03T09:14:59+05:30",
          simulatedFillTimestamp: "2026-10-03T09:16:01+05:30"
        })
      }),
    /Entry market-data reference must occur inside/
  );

  assertTypeError(
    () =>
      closePaperPosition({
        request: opened.request,
        position: opened.position,
        exitEvidence: createPaperFillEvidence({
          ...exitEvidence,
          referenceTimestamp: "2026-10-03T09:15:59+05:30",
          simulatedFillTimestamp: "2026-10-03T09:30:00+05:30"
        }),
        exitReason: "manual"
      }),
    /Exit market-data reference cannot be earlier/
  );

  assertTypeError(
    () =>
      closePaperPosition({
        request: opened.request,
        position: {
          ...opened.position,
          instrument: {
            ...opened.position.instrument,
            instrumentId: "NFO:DIFFERENT-INSTRUMENT"
          }
        },
        exitEvidence,
        exitReason: "manual"
      }),
    /instrument must match/
  );

  for (const drift of [
    { expiry: "2026-11-26" },
    { strike: 22100 },
    { optionSide: "put" }
  ]) {
    assertTypeError(
      () =>
        closePaperPosition({
          request: opened.request,
          position: {
            ...opened.position,
            instrument: {
              ...opened.position.instrument,
              optionContract: {
                ...opened.position.instrument.optionContract,
                ...drift
              }
            }
          },
          exitEvidence,
          exitReason: "manual"
        }),
      /instrument must match/
    );
  }

  console.log(
    "Paper trading domain tests passed: durable option-contract binding, plan math, request lifecycle, provenance-bound fills, long/short P&L, stop/target triggers and close semantics verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
