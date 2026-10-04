import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function closeTo(actual, expected, tolerance = 1e-8) {
  return Math.abs(actual - expected) <= tolerance;
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-cost-accounting-")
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
      "src/domain/paper-trading.ts",
      "src/modules/paper-trading/execution-friction.ts",
      "src/modules/paper-trading/portfolio-read-model.ts",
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
    `Paper cost accounting compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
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
    markPaperPosition,
    closePaperPosition,
    calculateClosedPaperPositionCostAdjustedPnl
  } = require(join(tempDir, "domain", "paper-trading.js"));
  const {
    createPaperExecutionFrictionEvidence
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "execution-friction.js"
    )
  );
  const {
    readPaperPortfolioFromMarketProvider
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "portfolio-read-model.js"
    )
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const frictionPolicy = {
    policyReference: "paper-cost-accounting-v1",
    entrySlippageBps: 100,
    exitSlippageBps: 200,
    fixedChargePerOrder: 10,
    turnoverChargeBps: 10,
    assumptions: [
      "Simulation-only charges; not a broker or statutory fee schedule."
    ]
  };

  function preparedRequest(id) {
    return preparePaperFollowForMarketData(
      createPaperFollowRequest({
        id,
        userId: "user-001",
        opportunityVersionId: `opportunity-${id}`,
        orderDraft: {
          instrument,
          side: "buy",
          quantity: 10,
          orderType: "market",
          productType: "intraday",
          validity: "day"
        },
        createdAt: "2026-10-04T09:15:00+05:30",
        expiresAt: "2026-10-04T15:30:00+05:30"
      }),
      "2026-10-04T09:15:30+05:30"
    );
  }

  function frictionFill({
    requestId,
    phase,
    side,
    observedPrice,
    timestamp
  }) {
    const executionFriction =
      createPaperExecutionFrictionEvidence(
        {
          phase,
          side,
          quantity: 10,
          observedPrice
        },
        frictionPolicy
      );

    return createPaperFillEvidence({
      paperFollowRequestId: requestId,
      executionMode: "paper",
      methodologyVersion:
        phase === "entry"
          ? "paper-entry-cost-v1"
          : "paper-exit-cost-v1",
      marketDataSourceReference:
        `fixture:${phase}:${requestId}`,
      referenceTimestamp: timestamp,
      simulatedFillTimestamp: timestamp,
      simulatedFillPrice: executionFriction.simulatedPrice,
      quantity: 10,
      assumptions: ["Cost-accounting fixture fill."],
      executionFriction
    });
  }

  const openRequest = preparedRequest("paper-cost-open-001");
  const openEntryEvidence = frictionFill({
    requestId: openRequest.id,
    phase: "entry",
    side: "buy",
    observedPrice: 100,
    timestamp: "2026-10-04T09:16:00+05:30"
  });
  const opened = openPaperPosition({
    id: "paper-cost-position-open-001",
    request: openRequest,
    plan: createPaperTradePlan({
      opportunityVersionId: openRequest.opportunityVersionId,
      direction: "long",
      quantity: 10,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    }),
    entryEvidence: openEntryEvidence
  });

  assert(
    closeTo(opened.position.entryPrice, 101) &&
      closeTo(
        openEntryEvidence.executionFriction.totalSimulatedCharges,
        11.01
      ),
    "Entry fixture must include slippage-adjusted fill price and explicit simulated charges."
  );

  const mark = markPaperPosition(opened.position, {
    positionId: opened.position.id,
    methodologyVersion: "paper-mark-cost-v1",
    marketDataSourceReference: "fixture:mark:open",
    markedAt: "2026-10-04T09:20:00+05:30",
    markPrice: 104
  });

  assert(
    closeTo(mark.unrealizedPnl, 30) &&
      closeTo(mark.entrySimulatedCharges, 11.01) &&
      closeTo(mark.unrealizedPnlAfterKnownCharges, 18.99),
    "Open paper mark must preserve gross P&L and subtract only known entry charges."
  );

  const closedRequest = preparedRequest("paper-cost-closed-001");
  const closedOpened = openPaperPosition({
    id: "paper-cost-position-closed-001",
    request: closedRequest,
    plan: createPaperTradePlan({
      opportunityVersionId: closedRequest.opportunityVersionId,
      direction: "long",
      quantity: 10,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    }),
    entryEvidence: frictionFill({
      requestId: closedRequest.id,
      phase: "entry",
      side: "buy",
      observedPrice: 100,
      timestamp: "2026-10-04T09:17:00+05:30"
    })
  });

  const exitEvidence = frictionFill({
    requestId: closedRequest.id,
    phase: "exit",
    side: "sell",
    observedPrice: 110,
    timestamp: "2026-10-04T09:30:00+05:30"
  });
  const closed = closePaperPosition({
    request: closedOpened.request,
    position: closedOpened.position,
    exitEvidence,
    exitReason: "manual"
  });

  const economics =
    calculateClosedPaperPositionCostAdjustedPnl(
      closed.position
    );

  assert(
    closeTo(economics.grossRealizedPnl, 68),
    "Gross realized P&L must use slippage-adjusted fill prices."
  );
  assert(
    closeTo(economics.entrySimulatedCharges, 11.01) &&
      closeTo(economics.exitSimulatedCharges, 11.078) &&
      closeTo(economics.totalSimulatedCharges, 22.088),
    "Closed economics must sum explicit entry and exit simulated charges."
  );
  assert(
    closeTo(
      economics.realizedPnlAfterSimulatedCharges,
      45.912
    ),
    "Cost-adjusted realized P&L must subtract charges once without double-counting slippage."
  );

  const legacyRequest = preparedRequest("paper-cost-legacy-001");
  const legacyEntry = createPaperFillEvidence({
    paperFollowRequestId: legacyRequest.id,
    executionMode: "paper",
    methodologyVersion: "paper-entry-legacy-v1",
    marketDataSourceReference: "fixture:legacy:entry",
    referenceTimestamp: "2026-10-04T09:18:00+05:30",
    simulatedFillTimestamp: "2026-10-04T09:18:00+05:30",
    simulatedFillPrice: 100,
    quantity: 10,
    assumptions: ["Legacy zero-friction fixture."]
  });
  const legacyOpened = openPaperPosition({
    id: "paper-cost-position-legacy-001",
    request: legacyRequest,
    plan: createPaperTradePlan({
      opportunityVersionId: legacyRequest.opportunityVersionId,
      direction: "long",
      quantity: 10,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    }),
    entryEvidence: legacyEntry
  });
  const legacyClosed = closePaperPosition({
    request: legacyOpened.request,
    position: legacyOpened.position,
    exitEvidence: createPaperFillEvidence({
      paperFollowRequestId: legacyRequest.id,
      executionMode: "paper",
      methodologyVersion: "paper-exit-legacy-v1",
      marketDataSourceReference: "fixture:legacy:exit",
      referenceTimestamp: "2026-10-04T09:31:00+05:30",
      simulatedFillTimestamp: "2026-10-04T09:31:00+05:30",
      simulatedFillPrice: 105,
      quantity: 10,
      assumptions: ["Legacy zero-friction fixture."]
    }),
    exitReason: "manual"
  });
  const legacyEconomics =
    calculateClosedPaperPositionCostAdjustedPnl(
      legacyClosed.position
    );
  assert(
    legacyEconomics.totalSimulatedCharges === 0 &&
      legacyEconomics.realizedPnlAfterSimulatedCharges ===
        legacyEconomics.grossRealizedPnl,
    "Legacy fills without friction evidence must keep zero-charge compatibility."
  );

  let providerReads = 0;
  const portfolio = await readPaperPortfolioFromMarketProvider(
    {
      async listForUser(userId) {
        assert(userId === "user-001", "Unexpected portfolio user.");
        return [
          {
            request: opened.request,
            position: opened.position,
            revision: 3
          },
          {
            request: closed.request,
            position: closed.position,
            revision: 4
          }
        ];
      }
    },
    {
      async readQuote(requestedInstrument) {
        providerReads += 1;
        return {
          instrument: requestedInstrument,
          sourceReference: "fixture:portfolio:quote",
          observedAt: "2026-10-04T09:31:59+05:30",
          receivedAt: "2026-10-04T09:31:59.050+05:30",
          lastPrice: 104,
          bid: 103.9,
          ask: 104.1
        };
      }
    },
    "user-001",
    "2026-10-04T09:32:00+05:30",
    {
      methodologyVersion: "paper-portfolio-cost-v1",
      freshnessPolicy: {
        policyReference: "paper-portfolio-cost-freshness-v1",
        maxAgeMs: 5000,
        maxFutureSkewMs: 1000
      }
    }
  );

  assert(
    providerReads === 1,
    "Portfolio must read one quote only for the open position."
  );
  assert(
    closeTo(portfolio.summary.realizedPnl, 68) &&
      closeTo(
        portfolio.summary.realizedPnlAfterSimulatedCharges,
        45.912
      ) &&
      closeTo(
        portfolio.summary.closedTradeSimulatedCharges,
        22.088
      ),
    "Portfolio closed summary must expose gross and cost-adjusted realized P&L."
  );
  assert(
    closeTo(portfolio.summary.unrealizedPnl, 30) &&
      closeTo(
        portfolio.summary.unrealizedPnlAfterKnownCharges,
        18.99
      ) &&
      closeTo(
        portfolio.summary.openEntrySimulatedCharges,
        11.01
      ),
    "Portfolio open summary must subtract only known entry charges."
  );
  assert(
    closeTo(portfolio.summary.totalPnl, 98) &&
      closeTo(
        portfolio.summary.totalPnlAfterKnownCharges,
        64.902
      ),
    "Portfolio total cost-adjusted P&L must reconcile closed and open row economics."
  );

  const openRow = portfolio.openTrades[0];
  const closedRow = portfolio.closedTrades[0];
  assert(
    openRow.mark.status === "fresh" &&
      closeTo(openRow.entrySimulatedCharges, 11.01) &&
      closeTo(
        openRow.mark.unrealizedPnlAfterKnownCharges,
        18.99
      ),
    "Open portfolio row must expose entry charges and cost-adjusted fresh mark."
  );
  assert(
    closeTo(closedRow.totalSimulatedCharges, 22.088) &&
      closeTo(
        closedRow.realizedPnlAfterSimulatedCharges,
        45.912
      ),
    "Closed portfolio row must expose explicit charges and cost-adjusted realized P&L."
  );

  console.log(
    "Paper cost accounting tests passed: gross P&L remains backward compatible, slippage is not double-counted, explicit simulated charges are deducted once, open positions subtract only known entry charges, and portfolio totals reconcile."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
