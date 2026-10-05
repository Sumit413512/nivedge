import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-portfolio-presentation-")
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
      "src/modules/paper-trading/portfolio-presentation.ts",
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
    `Paper portfolio presentation compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { createPaperPortfolioPresentation } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "portfolio-presentation.js"
    )
  );

  const instrumentA = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };
  const instrumentB = {
    market: "NFO",
    symbol: "BANKNIFTY26OCT52000PE",
    instrumentId: "NFO:BANKNIFTY26OCT52000PE"
  };
  const freshnessPolicy = {
    policyReference: "paper-portfolio-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 1000
  };

  const incomplete = createPaperPortfolioPresentation({
    userId: "user-001",
    evaluatedAt: "2026-10-05T12:00:00+05:30",
    freshnessPolicy,
    markMethodologyVersion: "paper-mark-v1",
    summary: {
      openTrades: 2,
      closedTrades: 1,
      pendingRequests: 1,
      cancelledRequests: 1,
      expiredRequests: 1,
      freshOpenTrades: 1,
      staleOpenTrades: 1,
      futureOpenTrades: 0,
      unavailableOpenTrades: 0,
      realizedPnl: -80,
      unrealizedPnl: null,
      totalPnl: null,
      grossRealizedPnl: -80,
      realizedSimulatedCharges: 20,
      netRealizedPnl: -100,
      grossUnrealizedPnl: null,
      openEntrySimulatedCharges: 25,
      netUnrealizedPnlToDate: null,
      grossTotalPnl: null,
      simulatedChargesToDate: 45,
      netTotalPnlToDate: null
    },
    openTrades: [
      {
        kind: "open",
        requestId: "paper-open-001",
        opportunityVersionId: "opportunity-v1",
        positionId: "position-001",
        revision: 3,
        symbol: instrumentA.symbol,
        market: instrumentA.market,
        direction: "long",
        quantity: 50,
        entryPrice: 100,
        openedAt: "2026-10-05T11:00:00+05:30",
        stopLoss: 95,
        target: 110,
        mark: {
          status: "fresh",
          quote: {
            instrument: instrumentA,
            sourceReference: "fixture:fresh",
            observedAt: "2026-10-05T11:59:59+05:30",
            receivedAt: "2026-10-05T11:59:59.100+05:30",
            lastPrice: 104,
            bid: 103.9,
            ask: 104.1
          },
          ageMs: 1000,
          policyReference: freshnessPolicy.policyReference,
          methodologyVersion: "paper-mark-v1",
          markPrice: 104,
          markedAt: "2026-10-05T11:59:59+05:30",
          unrealizedPnl: 200,
          unrealizedReturnPct: 4,
          grossUnrealizedPnl: 200,
          grossUnrealizedReturnPct: 4,
          entrySimulatedCharges: 10,
          netPnlToDate: 190,
          netReturnPctToDate: 3.8,
          exitTrigger: "none"
        }
      },
      {
        kind: "open",
        requestId: "paper-open-002",
        opportunityVersionId: "opportunity-v2",
        positionId: "position-002",
        revision: 2,
        symbol: instrumentB.symbol,
        market: instrumentB.market,
        direction: "short",
        quantity: 15,
        entryPrice: 210,
        openedAt: "2026-10-05T10:00:00+05:30",
        stopLoss: 225,
        target: 180,
        mark: {
          status: "market_data_stale",
          quote: {
            instrument: instrumentB,
            sourceReference: "fixture:stale",
            observedAt: "2026-10-05T11:50:00+05:30",
            receivedAt: "2026-10-05T11:50:00.100+05:30",
            lastPrice: 198,
            bid: 197.5,
            ask: 198.5
          },
          ageMs: 600000,
          policyReference: freshnessPolicy.policyReference
        }
      }
    ],
    closedTrades: [
      {
        kind: "closed",
        requestId: "paper-closed-001",
        opportunityVersionId: "opportunity-v3",
        positionId: "position-003",
        revision: 4,
        symbol: "RELIANCE26OCT3000CE",
        market: "NFO",
        direction: "long",
        quantity: 10,
        entryPrice: 100,
        openedAt: "2026-10-05T09:20:00+05:30",
        stopLoss: 90,
        target: 120,
        closedAt: "2026-10-05T10:30:00+05:30",
        exitPrice: 92,
        exitReason: "stop_loss",
        realizedPnl: -80,
        realizedReturnPct: -8,
        grossRealizedPnl: -80,
        grossRealizedReturnPct: -8,
        entrySimulatedCharges: 10,
        exitSimulatedCharges: 10,
        totalSimulatedCharges: 20,
        netRealizedPnl: -100,
        netRealizedReturnPct: -10
      }
    ],
    pendingRequests: [
      {
        kind: "pending",
        requestId: "paper-pending-001",
        opportunityVersionId: "opportunity-v4",
        revision: 1,
        symbol: "NIFTY26OCT22100CE",
        market: "NFO",
        quantity: 25,
        status: "awaiting_market_data",
        createdAt: "2026-10-05T11:58:00+05:30",
        expiresAt: "2026-10-05T15:30:00+05:30"
      }
    ],
    terminalRequests: [
      {
        kind: "terminal",
        requestId: "paper-cancelled-001",
        opportunityVersionId: "opportunity-v5",
        revision: 2,
        symbol: "NIFTY26OCT21900PE",
        market: "NFO",
        quantity: 50,
        status: "cancelled",
        terminalAt: "2026-10-05T11:30:00+05:30"
      },
      {
        kind: "terminal",
        requestId: "paper-expired-001",
        opportunityVersionId: "opportunity-v6",
        revision: 2,
        symbol: "BANKNIFTY26OCT51000CE",
        market: "NFO",
        quantity: 15,
        status: "expired",
        terminalAt: "2026-10-05T11:40:00+05:30"
      }
    ]
  });

  assert(!incomplete.openDataComplete, "Stale open mark must make aggregate open data incomplete.");
  assert(
    incomplete.openDataNote?.includes("do not have a fresh market price"),
    "Incomplete portfolio must explain why aggregate P&L is unavailable."
  );
  const openPnlSummary = incomplete.summary.find((item) => item.label === "Open P&L");
  const totalPnlSummary = incomplete.summary.find((item) => item.label === "Total P&L");
  assert(openPnlSummary?.value === "Unavailable", "Open P&L must stay unavailable when any open mark is stale.");
  assert(totalPnlSummary?.value === "Unavailable", "Total P&L must stay unavailable when any open mark is stale.");
  assert(
    incomplete.summary.find((item) => item.label === "Net Realized P&L")?.value.includes("100.00"),
    "Realized net P&L must remain independently visible."
  );

  const freshTrade = incomplete.openTrades[0];
  const staleTrade = incomplete.openTrades[1];
  assert(
    freshTrade?.markLabel === "Fresh price" && freshTrade.pnlValue?.includes("190.00"),
    "Fresh open trade must show mark and net P&L after entry charges."
  );
  assert(freshTrade?.exitSignal === "No exit level reached", "Fresh mark must expose exit-level observation clearly.");
  assert(
    staleTrade?.markLabel === "Price stale" && staleTrade.pnlValue === null,
    "Stale open trade must not display stale P&L."
  );
  assert(
    staleTrade?.dataNote?.includes("hidden because the latest market price is stale"),
    "Stale trade must explain the hidden P&L."
  );
  assert(staleTrade?.side === "SELL", "Short paper position must display SELL.");

  const closed = incomplete.closedTrades[0];
  assert(closed?.netPnl.includes("100.00"), "Closed row must display net realized P&L.");
  assert(closed?.netPnlTone === "negative", "Negative net result must have negative tone.");
  assert(closed?.charges.includes("20.00"), "Closed row must show simulated charges separately.");
  assert(closed?.exitReason === "Stop Loss", "Exit reason must use familiar trader wording.");
  assert(closed?.closedAt.endsWith("IST"), "Closed timestamp must use IST.");

  assert(
    incomplete.pendingRequests[0]?.statusLabel === "Waiting for market data",
    "Pending market-data request must use simple status wording."
  );
  assert(
    incomplete.terminalRequests.map((item) => item.statusLabel).join(",") === "Cancelled,Expired",
    "Terminal plans must distinguish cancelled and expired states."
  );

  const complete = createPaperPortfolioPresentation({
    ...{
      userId: "user-001",
      evaluatedAt: "2026-10-05T12:00:00+05:30",
      freshnessPolicy,
      markMethodologyVersion: "paper-mark-v1"
    },
    summary: {
      openTrades: 1,
      closedTrades: 0,
      pendingRequests: 0,
      cancelledRequests: 0,
      expiredRequests: 0,
      freshOpenTrades: 1,
      staleOpenTrades: 0,
      futureOpenTrades: 0,
      unavailableOpenTrades: 0,
      realizedPnl: 0,
      unrealizedPnl: 200,
      totalPnl: 200,
      grossRealizedPnl: 0,
      realizedSimulatedCharges: 0,
      netRealizedPnl: 0,
      grossUnrealizedPnl: 200,
      openEntrySimulatedCharges: 10,
      netUnrealizedPnlToDate: 190,
      grossTotalPnl: 200,
      simulatedChargesToDate: 10,
      netTotalPnlToDate: 190
    },
    openTrades: [
      {
        kind: "open",
        requestId: "paper-open-001",
        opportunityVersionId: "opportunity-v1",
        positionId: "position-001",
        revision: 3,
        symbol: instrumentA.symbol,
        market: instrumentA.market,
        direction: "long",
        quantity: 50,
        entryPrice: 100,
        openedAt: "2026-10-05T11:00:00+05:30",
        stopLoss: 95,
        target: 110,
        mark: {
          status: "fresh",
          quote: {
            instrument: instrumentA,
            sourceReference: "fixture:fresh",
            observedAt: "2026-10-05T11:59:59+05:30",
            receivedAt: "2026-10-05T11:59:59.100+05:30",
            lastPrice: 104,
            bid: 103.9,
            ask: 104.1
          },
          ageMs: 1000,
          policyReference: freshnessPolicy.policyReference,
          methodologyVersion: "paper-mark-v1",
          markPrice: 104,
          markedAt: "2026-10-05T11:59:59+05:30",
          unrealizedPnl: 200,
          unrealizedReturnPct: 4,
          grossUnrealizedPnl: 200,
          grossUnrealizedReturnPct: 4,
          entrySimulatedCharges: 10,
          netPnlToDate: 190,
          netReturnPctToDate: 3.8,
          exitTrigger: "target"
        }
      }
    ],
    closedTrades: [],
    pendingRequests: [],
    terminalRequests: []
  });

  assert(complete.openDataComplete, "All fresh open marks must mark portfolio data complete.");
  assert(complete.openDataNote === null, "Complete open data must not show a missing-data warning.");
  assert(
    complete.summary.find((item) => item.label === "Open P&L")?.value.includes("190.00"),
    "Complete portfolio must show net open P&L."
  );
  assert(
    complete.summary.find((item) => item.label === "Total P&L")?.value.includes("190.00"),
    "Complete portfolio must show net total P&L."
  );
  assert(complete.openTrades[0]?.exitSignal === "Target reached", "Target trigger must use clear trader language.");

  const componentSource = readFileSync(
    "src/components/paper-trading/paper-portfolio-view.tsx",
    "utf8"
  );
  const stylesSource = readFileSync(
    "src/components/paper-trading/paper-portfolio-view.module.css",
    "utf8"
  );
  assert(
    componentSource.includes("PAPER / SIMULATED — NO BROKER EXECUTION"),
    "Portfolio UI must retain the exact paper-only boundary."
  );
  assert(
    componentSource.includes("Positions & History") &&
      componentSource.includes("Current paper positions") &&
      componentSource.includes("Paper trade history"),
    "Portfolio UI must expose familiar positions/history hierarchy."
  );
  assert(
    stylesSource.includes("@media (max-width: 760px)") &&
      stylesSource.includes(".table td:nth-child(4)::before { content: \"Net P&L\"; }"),
    "Closed-trade table must transform into labelled mobile cards instead of shrinking blindly."
  );
  for (const forbidden of [
    "Evidence passport",
    "Expert provenance",
    "Decision intelligence",
    "Opportunity engine",
    "controlled read model",
    "Request failed"
  ]) {
    assert(
      !componentSource.toLowerCase().includes(forbidden.toLowerCase()),
      `Paper portfolio UI must not expose jargon/raw failure text: ${forbidden}`
    );
  }

  console.log(
    "Paper portfolio presentation tests passed: shared INR/IST formatting, fresh-only aggregate P&L, per-position stale fail-closed behavior, net/gross/charges history, pending/terminal labels, mobile closed-trade cards and exact paper-only boundary verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
