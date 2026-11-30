import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertThrows(fn, pattern, message) {
  try {
    fn();
  } catch (error) {
    assert(error instanceof TypeError, `${message}: expected TypeError.`);
    assert(pattern.test(error.message), `${message}: unexpected message ${error.message}`);
    return;
  }
  throw new Error(`${message}: expected an exception.`);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-paper-history-filter-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compile = spawnSync(
    tscBinary,
    [
      "src/modules/paper-trading/portfolio-filter.ts",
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
    `Paper portfolio filter compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { filterPaperPortfolioByOptionSelection } = require(
    join(tempDir, "modules", "paper-trading", "portfolio-filter.js")
  );

  const exactContract = {
    kind: "option",
    underlying: "NIFTY",
    expiry: "2026-10-29",
    strike: 22000,
    optionSide: "call"
  };
  const putContract = {
    ...exactContract,
    optionSide: "put"
  };
  const otherStrikeContract = {
    ...exactContract,
    strike: 22100
  };

  const portfolio = {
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
      expiredRequests: 0,
      freshOpenTrades: 1,
      staleOpenTrades: 0,
      futureOpenTrades: 0,
      unavailableOpenTrades: 1,
      realizedPnl: 200,
      unrealizedPnl: null,
      totalPnl: null,
      grossRealizedPnl: 200,
      realizedSimulatedCharges: 20,
      netRealizedPnl: 180,
      grossUnrealizedPnl: null,
      openEntrySimulatedCharges: 15,
      netUnrealizedPnlToDate: null,
      grossTotalPnl: null,
      simulatedChargesToDate: 35,
      netTotalPnlToDate: null
    },
    openTrades: [
      {
        kind: "open",
        requestId: "open-fresh",
        opportunityVersionId: "opp-1",
        positionId: "pos-1",
        revision: 2,
        symbol: "NIFTY26OCT22000CE",
        market: "NFO",
        optionContract: exactContract,
        direction: "long",
        quantity: 50,
        entryPrice: 100,
        openedAt: "2026-10-05T14:00:00+05:30",
        stopLoss: 90,
        target: 120,
        entrySimulatedCharges: 10,
        mark: {
          status: "fresh",
          quote: {},
          ageMs: 1000,
          policyReference: "paper-freshness-v1",
          methodologyVersion: "paper-mark-v1",
          markPrice: 102,
          markedAt: "2026-10-05T15:30:00+05:30",
          unrealizedPnl: 100,
          unrealizedReturnPct: 2,
          grossUnrealizedPnl: 100,
          grossUnrealizedReturnPct: 2,
          entrySimulatedCharges: 10,
          netPnlToDate: 90,
          netReturnPctToDate: 1.8,
          exitTrigger: "none"
        }
      },
      {
        kind: "open",
        requestId: "open-unavailable",
        opportunityVersionId: "opp-2",
        positionId: "pos-2",
        revision: 2,
        symbol: "NIFTY26OCT22000CE",
        market: "NFO",
        optionContract: exactContract,
        direction: "long",
        quantity: 25,
        entryPrice: 80,
        openedAt: "2026-10-05T13:00:00+05:30",
        stopLoss: 70,
        target: 95,
        entrySimulatedCharges: 5,
        mark: { status: "market_data_unavailable" }
      }
    ],
    closedTrades: [
      {
        kind: "closed",
        requestId: "closed-match",
        opportunityVersionId: "opp-3",
        positionId: "pos-3",
        revision: 3,
        symbol: "NIFTY26OCT22000CE",
        market: "NFO",
        optionContract: exactContract,
        direction: "long",
        quantity: 50,
        entryPrice: 90,
        openedAt: "2026-10-05T10:00:00+05:30",
        stopLoss: 82,
        target: 100,
        entrySimulatedCharges: 10,
        closedAt: "2026-10-05T11:00:00+05:30",
        exitPrice: 94,
        exitReason: "manual",
        realizedPnl: 200,
        realizedReturnPct: 4.44,
        grossRealizedPnl: 200,
        grossRealizedReturnPct: 4.44,
        exitSimulatedCharges: 10,
        totalSimulatedCharges: 20,
        netRealizedPnl: 180,
        netRealizedReturnPct: 4
      }
    ],
    pendingRequests: [
      {
        kind: "pending",
        requestId: "pending-other-strike",
        opportunityVersionId: "opp-4",
        revision: 1,
        symbol: "NIFTY26OCT22100CE",
        market: "NFO",
        optionContract: otherStrikeContract,
        quantity: 50,
        status: "draft",
        createdAt: "2026-10-05T12:00:00+05:30",
        expiresAt: "2026-10-05T16:00:00+05:30"
      },
      {
        kind: "pending",
        requestId: "pending-put",
        opportunityVersionId: "opp-5",
        revision: 1,
        symbol: "NIFTY26OCT22000PE",
        market: "NFO",
        optionContract: putContract,
        quantity: 50,
        status: "awaiting_market_data",
        createdAt: "2026-10-05T12:30:00+05:30",
        expiresAt: "2026-10-05T16:00:00+05:30"
      }
    ],
    terminalRequests: [
      {
        kind: "terminal",
        requestId: "legacy-symbol-lookalike",
        opportunityVersionId: "opp-legacy",
        revision: 2,
        symbol: "NIFTY26OCT22000CE",
        market: "NFO",
        optionContract: null,
        quantity: 50,
        status: "cancelled",
        terminalAt: "2026-10-05T09:00:00+05:30"
      }
    ]
  };

  const exact = filterPaperPortfolioByOptionSelection(portfolio, {
    underlying: "NIFTY",
    expiry: "2026-10-29",
    strike: 22000,
    optionSide: "call"
  });

  assert(exact.counts.totalRows === 6, "Filter must count every owner-scoped stored row.");
  assert(exact.counts.matchedRows === 3, "Exact contract filter must return only exact durable matches.");
  assert(exact.counts.excludedUnclassifiedRows === 1, "Legacy rows without durable option identity must be reported separately.");
  assert(exact.counts.excludedOtherRows === 2, "Other classified contracts must stay outside the exact selection.");
  assert(exact.portfolio.openTrades.length === 2, "Both exact open positions must remain.");
  assert(exact.portfolio.closedTrades.length === 1, "Exact closed result must remain.");
  assert(exact.portfolio.pendingRequests.length === 0, "Other strike/side pending rows must be excluded.");
  assert(exact.portfolio.terminalRequests.length === 0, "Symbol-like legacy rows must never be inferred into the filtered result.");

  assert(exact.portfolio.summary.openTrades === 2, "Filtered summary must count only exact open trades.");
  assert(exact.portfolio.summary.closedTrades === 1, "Filtered summary must count only exact closed trades.");
  assert(exact.portfolio.summary.grossRealizedPnl === 200, "Filtered realized P&L must be recomputed from matched closed rows.");
  assert(exact.portfolio.summary.realizedSimulatedCharges === 20, "Filtered realized charges must be recomputed.");
  assert(exact.portfolio.summary.openEntrySimulatedCharges === 15, "Filtered open entry charges must remain accurate even when a mark is unavailable.");
  assert(exact.portfolio.summary.simulatedChargesToDate === 35, "Filtered charges-to-date must combine matched open and closed charges.");
  assert(exact.portfolio.summary.grossUnrealizedPnl === null, "One unavailable matched open mark must keep current gross P&L unknown.");
  assert(exact.portfolio.summary.netUnrealizedPnlToDate === null, "One unavailable matched open mark must keep current net P&L unknown.");
  assert(exact.portfolio.summary.netTotalPnlToDate === null, "Filtered total current P&L must not be fabricated when a matched open mark is unavailable.");

  const underlyingOnly = filterPaperPortfolioByOptionSelection(portfolio, {
    underlying: "NIFTY"
  });
  assert(underlyingOnly.counts.matchedRows === 5, "Underlying-only selection must include every classified NIFTY option row.");
  assert(underlyingOnly.counts.excludedUnclassifiedRows === 1, "Underlying-only selection must still exclude legacy unclassified rows.");
  assert(underlyingOnly.counts.excludedOtherRows === 0, "All classified rows in this fixture share the selected underlying.");

  assert(portfolio.pendingRequests.length === 2, "Filtering must not mutate the authoritative account-wide portfolio.");
  assert(portfolio.terminalRequests.length === 1, "Filtering must leave legacy rows in the authoritative source model.");

  assertThrows(
    () => filterPaperPortfolioByOptionSelection(portfolio, {
      underlying: "NIFTY",
      optionSide: "call"
    }),
    /requires selection\.strike/,
    "Option side without strike must fail closed"
  );
  assertThrows(
    () => filterPaperPortfolioByOptionSelection(portfolio, {
      underlying: "NIFTY",
      expiry: "2026-02-30"
    }),
    /valid YYYY-MM-DD date/,
    "Invalid expiry must fail closed"
  );

  console.log(
    "Paper portfolio stored-identity filter passed: exact/partial matching, legacy exclusion, immutable source rows and filtered P&L/charge summaries verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
