import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function closeTo(actual, expected, tolerance = 1e-9) {
  return Math.abs(actual - expected) <= tolerance;
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-portfolio-accounting-")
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
      "src/modules/paper-trading/portfolio-read-model.ts",
      "src/modules/paper-trading/commands.ts",
      "src/modules/paper-trading/in-memory-repository.ts",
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
    `Paper portfolio accounting compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    InMemoryPaperTradingRepository
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "in-memory-repository.js"
    )
  );
  const {
    planCreatePaperTradingMutation,
    planPreparePaperTradingMutation,
    planOpenPaperTradingMutation,
    planClosePaperTradingMutation,
    applyPaperTradingMutation
  } = require(
    join(tempDir, "modules", "paper-trading", "commands.js")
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
  const {
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));

  const repository = new InMemoryPaperTradingRepository();

  function requestInput(id, symbol) {
    return {
      id,
      userId: "user-001",
      opportunityVersionId: `opportunity-${id}`,
      orderDraft: {
        instrument: {
          market: "NFO",
          symbol,
          instrumentId: `NFO:${symbol}`
        },
        side: "buy",
        quantity: 10,
        orderType: "market",
        productType: "intraday",
        validity: "day"
      },
      createdAt: "2026-10-04T09:15:00+05:30",
      expiresAt: "2026-10-04T15:30:00+05:30"
    };
  }

  function entryEvidence(requestId, source) {
    return createPaperFillEvidence({
      paperFollowRequestId: requestId,
      executionMode: "paper",
      methodologyVersion: "paper-entry-friction-v1",
      marketDataSourceReference: source,
      referenceTimestamp: "2026-10-04T09:16:00+05:30",
      simulatedFillTimestamp: "2026-10-04T09:16:00.200+05:30",
      simulatedFillPrice: 101,
      quantity: 10,
      assumptions: ["Fixture entry."],
      executionFriction: {
        policyReference: "paper-friction-v1",
        phase: "entry",
        side: "buy",
        observedPrice: 100,
        configuredSlippageBps: 100,
        effectiveSlippageBps: 100,
        simulatedPrice: 101,
        turnover: 1010,
        slippageCost: 10,
        fixedSimulatedCharge: 10,
        turnoverChargeBps: 10,
        turnoverSimulatedCharge: 1.01,
        totalSimulatedCharges: 11.01,
        totalExecutionFriction: 21.01,
        assumptions: ["Simulated costs only."]
      }
    });
  }

  function exitEvidence(requestId, source) {
    return createPaperFillEvidence({
      paperFollowRequestId: requestId,
      executionMode: "paper",
      methodologyVersion: "paper-exit-friction-v1",
      marketDataSourceReference: source,
      referenceTimestamp: "2026-10-04T09:30:00+05:30",
      simulatedFillTimestamp: "2026-10-04T09:30:00.200+05:30",
      simulatedFillPrice: 107.8,
      quantity: 10,
      assumptions: ["Fixture exit."],
      executionFriction: {
        policyReference: "paper-friction-v1",
        phase: "exit",
        side: "sell",
        observedPrice: 110,
        configuredSlippageBps: 200,
        effectiveSlippageBps: 200,
        simulatedPrice: 107.8,
        turnover: 1078,
        slippageCost: 22,
        fixedSimulatedCharge: 10,
        turnoverChargeBps: 10,
        turnoverSimulatedCharge: 1.078,
        totalSimulatedCharges: 11.078,
        totalExecutionFriction: 33.078,
        assumptions: ["Simulated costs only."]
      }
    });
  }

  async function createPreparedOpen(id, symbol, positionId) {
    const created = await applyPaperTradingMutation(
      repository,
      planCreatePaperTradingMutation({
        mutationId: `create-${id}`,
        request: requestInput(id, symbol)
      })
    );
    assert(created.status === "applied", "Create must apply.");

    const prepared = await applyPaperTradingMutation(
      repository,
      planPreparePaperTradingMutation(
        created.aggregate,
        {
          mutationId: `prepare-${id}`,
          preparedAt: "2026-10-04T09:15:30+05:30"
        }
      )
    );
    assert(prepared.status === "applied", "Prepare must apply.");

    const opened = await applyPaperTradingMutation(
      repository,
      planOpenPaperTradingMutation(
        prepared.aggregate,
        {
          mutationId: `open-${id}`,
          positionId,
          plan: {
            opportunityVersionId:
              prepared.aggregate.request.opportunityVersionId,
            direction: "long",
            quantity: 10,
            intendedEntry: 100,
            stopLoss: 95,
            target: 110
          },
          entryEvidence: entryEvidence(
            id,
            `fixture:${symbol}:entry`
          )
        }
      )
    );
    assert(opened.status === "applied", "Open must apply.");

    return opened.aggregate;
  }

  const openAggregate = await createPreparedOpen(
    "portfolio-accounting-open",
    "NIFTY-ACCOUNTING-OPEN",
    "position-accounting-open"
  );

  const closedOpenAggregate = await createPreparedOpen(
    "portfolio-accounting-closed",
    "NIFTY-ACCOUNTING-CLOSED",
    "position-accounting-closed"
  );

  const closed = await applyPaperTradingMutation(
    repository,
    planClosePaperTradingMutation(
      closedOpenAggregate,
      {
        mutationId: "close-portfolio-accounting",
        exitReason: "manual",
        exitEvidence: exitEvidence(
          "portfolio-accounting-closed",
          "fixture:NIFTY-ACCOUNTING-CLOSED:exit"
        )
      }
    )
  );
  assert(closed.status === "applied", "Close must apply.");

  const portfolio = await readPaperPortfolioFromMarketProvider(
    repository,
    {
      async readQuote(instrument) {
        if (
          instrument.instrumentId !==
          openAggregate.position.instrument.instrumentId
        ) {
          throw new Error(
            `Unexpected quote request for ${instrument.instrumentId}.`
          );
        }

        return {
          instrument,
          sourceReference: "fixture:open-mark",
          observedAt: "2026-10-04T10:59:00+05:30",
          receivedAt: "2026-10-04T10:59:00.100+05:30",
          lastPrice: 105,
          bid: 104.9,
          ask: 105.1
        };
      }
    },
    "user-001",
    "2026-10-04T11:00:00+05:30",
    {
      methodologyVersion: "paper-portfolio-accounting-v1",
      freshnessPolicy: {
        policyReference: "paper-portfolio-accounting-fresh-v1",
        maxAgeMs: 300_000,
        maxFutureSkewMs: 1_000
      }
    }
  );

  assert(
    portfolio.summary.openTrades === 1 &&
      portfolio.summary.closedTrades === 1,
    "Portfolio accounting fixture lifecycle counts are incorrect."
  );

  assert(
    closeTo(portfolio.summary.grossRealizedPnl, 68) &&
      closeTo(portfolio.summary.realizedSimulatedCharges, 22.088) &&
      closeTo(portfolio.summary.netRealizedPnl, 45.912),
    "Portfolio realized gross/charges/net accounting is incorrect."
  );

  assert(
    closeTo(portfolio.summary.grossUnrealizedPnl, 40) &&
      closeTo(portfolio.summary.openEntrySimulatedCharges, 11.01) &&
      closeTo(portfolio.summary.netUnrealizedPnlToDate, 28.99),
    "Portfolio open gross/entry-charge/net-to-date accounting is incorrect."
  );

  assert(
    closeTo(portfolio.summary.grossTotalPnl, 108) &&
      closeTo(portfolio.summary.simulatedChargesToDate, 33.098) &&
      closeTo(portfolio.summary.netTotalPnlToDate, 74.902),
    "Portfolio combined gross/charges/net totals are incorrect."
  );

  assert(
    closeTo(portfolio.summary.realizedPnl, 68) &&
      closeTo(portfolio.summary.unrealizedPnl, 40) &&
      closeTo(portfolio.summary.totalPnl, 108),
    "Legacy P&L summary fields must remain gross compatibility aliases."
  );

  const openTrade = portfolio.openTrades[0];
  assert(
    openTrade.mark.status === "fresh" &&
      closeTo(openTrade.mark.grossUnrealizedPnl, 40) &&
      closeTo(openTrade.mark.entrySimulatedCharges, 11.01) &&
      closeTo(openTrade.mark.netPnlToDate, 28.99),
    "Open portfolio row must expose explicit gross, charge and net-to-date accounting."
  );

  const closedTrade = portfolio.closedTrades[0];
  assert(
    closeTo(closedTrade.grossRealizedPnl, 68) &&
      closeTo(closedTrade.totalSimulatedCharges, 22.088) &&
      closeTo(closedTrade.netRealizedPnl, 45.912),
    "Closed portfolio row must expose explicit gross, charge and net accounting."
  );

  console.log(
    "Paper portfolio accounting tests passed: open and closed friction-aware trades aggregate to explicit gross P&L, simulated charges and net P&L while legacy fields remain gross aliases."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
