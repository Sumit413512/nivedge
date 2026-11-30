import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-paper-list-presentation-"));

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
    `Paper list presentation compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { createPaperTradePortfolioPresentation } = require(
    join(tempDir, "modules", "paper-trading", "portfolio-presentation.js")
  );

  const model = createPaperTradePortfolioPresentation({
    userId: "user-001",
    evaluatedAt: "2026-10-05T15:30:00+05:30",
    freshnessPolicy: {
      policyReference: "paper-freshness-v1",
      maxAgeMs: 5000,
      maxFutureSkewMs: 1000
    },
    markMethodologyVersion: "paper-mark-v1",
    summary: {
      openTrades: 2,
      closedTrades: 1,
      pendingRequests: 2,
      cancelledRequests: 1,
      expiredRequests: 1,
      freshOpenTrades: 1,
      staleOpenTrades: 0,
      futureOpenTrades: 0,
      unavailableOpenTrades: 1,
      realizedPnl: 500,
      unrealizedPnl: null,
      totalPnl: null,
      grossRealizedPnl: 500,
      realizedSimulatedCharges: 20,
      netRealizedPnl: 480,
      grossUnrealizedPnl: null,
      openEntrySimulatedCharges: 20,
      netUnrealizedPnlToDate: null,
      grossTotalPnl: null,
      simulatedChargesToDate: 40,
      netTotalPnlToDate: null
    },
    openTrades: [
      {
        kind: "open",
        requestId: "open-fresh",
        opportunityVersionId: "opp-v1",
        positionId: "position-1",
        revision: 3,
        symbol: "NIFTY26OCT22000CE",
        market: "NFO",
        optionContract: {
          kind: "option",
          underlying: "NIFTY",
          expiry: "2026-10-29",
          strike: 22000,
          optionSide: "call"
        },
        direction: "long",
        quantity: 50,
        entryPrice: 100,
        openedAt: "2026-10-05T14:00:00+05:30",
        stopLoss: 95,
        target: 110,
        mark: {
          status: "fresh",
          quote: {
            instrument: {
              market: "NFO",
              symbol: "NIFTY26OCT22000CE",
              instrumentId: "NFO:NIFTY26OCT22000CE"
            },
            sourceReference: "fixture:fresh",
            observedAt: "2026-10-05T15:29:59+05:30",
            bid: 104,
            ask: 104.2,
            last: 104.1
          },
          ageMs: 1000,
          policyReference: "paper-freshness-v1",
          methodologyVersion: "paper-mark-v1",
          markPrice: 104,
          markedAt: "2026-10-05T15:29:59+05:30",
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
        requestId: "open-unavailable",
        opportunityVersionId: "opp-v2",
        positionId: "position-2",
        revision: 2,
        symbol: "BANKNIFTY26OCT50000PE",
        market: "NFO",
        direction: "short",
        quantity: 30,
        entryPrice: 80,
        openedAt: "2026-10-05T13:00:00+05:30",
        stopLoss: 90,
        target: 60,
        mark: { status: "market_data_unavailable" }
      }
    ],
    closedTrades: [
      {
        kind: "closed",
        requestId: "closed-1",
        opportunityVersionId: "opp-v3",
        positionId: "position-3",
        revision: 4,
        symbol: "NIFTY26OCT22100CE",
        market: "NFO",
        direction: "long",
        quantity: 50,
        entryPrice: 90,
        openedAt: "2026-10-05T10:00:00+05:30",
        stopLoss: 82,
        target: 100,
        closedAt: "2026-10-05T11:00:00+05:30",
        exitPrice: 100,
        exitReason: "target",
        realizedPnl: 500,
        realizedReturnPct: 11.11,
        grossRealizedPnl: 500,
        grossRealizedReturnPct: 11.11,
        entrySimulatedCharges: 10,
        exitSimulatedCharges: 10,
        totalSimulatedCharges: 20,
        netRealizedPnl: 480,
        netRealizedReturnPct: 10.67
      }
    ],
    pendingRequests: [
      {
        kind: "pending",
        requestId: "waiting-1",
        opportunityVersionId: "opp-v4",
        revision: 2,
        symbol: "NIFTY26OCT21900PE",
        market: "NFO",
        quantity: 50,
        status: "awaiting_market_data",
        createdAt: "2026-10-05T12:00:00+05:30",
        expiresAt: "2026-10-05T15:30:00+05:30"
      },
      {
        kind: "pending",
        requestId: "draft-1",
        opportunityVersionId: "opp-v5",
        revision: 1,
        symbol: "RELIANCE26OCT3000CE",
        market: "NFO",
        quantity: 250,
        status: "draft",
        createdAt: "2026-10-05T11:30:00+05:30",
        expiresAt: "2026-10-05T15:30:00+05:30"
      }
    ],
    terminalRequests: [
      {
        kind: "terminal",
        requestId: "cancelled-1",
        opportunityVersionId: "opp-v6",
        revision: 2,
        symbol: "TCS26OCT4000CE",
        market: "NFO",
        quantity: 175,
        status: "cancelled",
        terminalAt: "2026-10-05T10:30:00+05:30"
      },
      {
        kind: "terminal",
        requestId: "expired-1",
        opportunityVersionId: "opp-v7",
        revision: 2,
        symbol: "INFY26OCT1600PE",
        market: "NFO",
        quantity: 400,
        status: "expired",
        terminalAt: "2026-10-05T10:00:00+05:30"
      }
    ]
  });

  assert(model.openTrades.length === 2, "Open trades must stay separate from history.");
  assert(model.waitingTrades.length === 2, "Draft/waiting plans must stay separate from positions.");
  assert(model.closedTrades.length === 1, "Closed paper trades must be projected separately.");
  assert(model.otherHistory.length === 2, "Cancelled/expired plans must remain visible in history.");
  assert(model.totalRows === 7, "Portfolio presentation must account for every projected row exactly once.");

  const fresh = model.openTrades[0];
  assert(fresh.side === "BUY" && fresh.statusLabel === "Open", "Long open position must use BUY/Open trader wording.");
  assert(
    fresh.contractLabel === "NIFTY · 2026-10-29 · 22,000 CALL",
    "Stored option contract identity must be visible without parsing the trading symbol."
  );
  assert(fresh.pnlLabel === "Net P&L to date", "Fresh open trade must lead with net P&L to date.");
  assert(fresh.pnlValue?.includes("190.00"), "Fresh open trade must show cost-adjusted net P&L.");
  assert(fresh.pnlTone === "positive", "Positive paper P&L must use positive tone.");
  assert(fresh.timeValue.endsWith("IST"), "Paper list timestamps must display in IST.");
  assert(fresh.metrics.some((metric) => metric.label === "Stop Loss"), "Open rows must use familiar Stop Loss wording.");

  const unavailable = model.openTrades[1];
  assert(unavailable.side === "SELL", "Short paper position must use SELL wording.");
  assert(unavailable.pnlValue === null, "Open P&L must not be fabricated without a fresh mark.");
  assert(unavailable.note?.includes("fresh market price"), "Unavailable P&L must explain the fresh-price requirement.");

  const closed = model.closedTrades[0];
  assert(closed.pnlLabel === "Net P&L" && closed.pnlValue?.includes("480.00"), "Closed row must lead with net realized P&L.");
  assert(closed.metrics.some((metric) => metric.label === "Charges" && metric.value.includes("20.00")), "Closed row must expose simulated charges separately.");
  assert(closed.metrics.some((metric) => metric.label === "Gross P&L" && metric.value.includes("500.00")), "Closed row must preserve gross P&L separately from charges.");

  assert(model.waitingTrades[0].statusLabel === "Waiting for market data", "Awaiting state must use simple trader language.");
  assert(model.waitingTrades[1].statusLabel === "Draft", "Draft state must stay explicit.");
  assert(model.otherHistory[0].statusLabel === "Cancelled", "Cancelled plans must stay visible.");
  assert(model.otherHistory[1].statusLabel === "Expired", "Expired plans must stay visible.");

  assert(model.summary.closedNetPnl.includes("480.00"), "Summary must expose closed net P&L.");
  assert(model.summary.currentNetPnl === null, "Portfolio current P&L must be unavailable if any open trade lacks a fresh mark.");
  assert(model.summary.currentPnlNote?.includes("fresh market price"), "Summary must explain unavailable current P&L.");
  assert(model.summary.chargesToDate.includes("40.00"), "Summary must keep simulated charges visible.");

  const componentSource = readFileSync(
    "src/components/paper-trading/paper-trade-list-view.tsx",
    "utf8"
  );
  const styles = readFileSync(
    "src/components/paper-trading/paper-trade-list-view.module.css",
    "utf8"
  );

  assert(componentSource.includes("PAPER / SIMULATED — NO BROKER EXECUTION"), "Paper list UI must retain the exact simulation boundary.");
  assert(componentSource.includes("trade.contractLabel"), "Paper list UI must render stored option contract identity when available.");
  assert(componentSource.includes("NIVEDGE does not create sample positions or made-up P&amp;L"), "Empty state must reject fake portfolio data explicitly.");
  assert(componentSource.includes("Open Trades") && componentSource.includes("Trade History"), "Paper list UI must expose familiar open/history sections.");
  assert(styles.includes("@media (max-width: 620px)"), "Paper list must include dedicated mobile layout rules.");

  for (const forbidden of [
    "Evidence passport",
    "Expert provenance",
    "Decision intelligence",
    "Opportunity engine",
    "controlled read model",
    "Request failed",
    "submitOrder(",
    "createClient(",
    "supabase."
  ]) {
    assert(
      !componentSource.toLowerCase().includes(forbidden.toLowerCase()),
      `Paper list UI must not expose jargon/runtime activation: ${forbidden}`
    );
  }

  console.log(
    "Paper trade list presentation tests passed: stored option-contract labels, open/waiting/closed/history separation, fresh-only current P&L, net/gross/charges accounting, INR/IST formatting, responsive UI and paper-only boundary verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
