import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-detail-presentation-")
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
      "src/modules/paper-trading/trade-detail-presentation.ts",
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
    `Paper detail presentation compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { createPaperTradeDetailPresentation } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "trade-detail-presentation.js"
    )
  );

  const setupSnapshot = {
    snapshotVersion: "paper-setup-snapshot-v1",
    opportunityId: "opportunity-001",
    opportunityVersionId: "opportunity-version-001",
    opportunityVersionNumber: 7,
    instrument: {
      market: "NFO",
      symbol: "NIFTY26OCT22000CE",
      instrumentId: "NFO:NIFTY26OCT22000CE"
    },
    direction: "long",
    executionMode: "paper",
    publishedAt: "2026-10-05T09:00:00+05:30",
    validUntil: "2026-10-05T15:30:00+05:30",
    source: {
      expertProfileId: "expert-001",
      displayName: "Market Desk",
      organizationName: "NIVEDGE Research",
      legalName: "NIVEDGE Research",
      registrationType: "research_analyst",
      registrationNumber: "RA-001",
      registrationStatus: "active",
      publicationPermission: "allowed",
      sourceLabel: "Market Desk"
    },
    capturedAt: "2026-10-05T09:05:00+05:30"
  };

  const baseTrade = {
    userId: "user-001",
    tradingRevision: 3,
    request: {
      requestId: "paper-request-001",
      opportunityVersionId: "opportunity-version-001",
      status: "active",
      symbol: "NIFTY26OCT22000CE",
      market: "NFO",
      optionContract: {
        kind: "option",
        underlying: "NIFTY",
        expiry: "2026-10-29",
        strike: 22000,
        optionSide: "call"
      },
      side: "buy",
      quantity: 50,
      createdAt: "2026-10-05T09:05:00+05:30",
      expiresAt: "2026-10-05T15:30:00+05:30"
    },
    setupSnapshot,
    journal: {
      status: "not_created",
      revision: null,
      entries: []
    }
  };

  const open = createPaperTradeDetailPresentation({
    ...baseTrade,
    position: {
      positionId: "paper-position-001",
      direction: "long",
      quantity: 50,
      entryPrice: 101.25,
      openedAt: "2026-10-05T09:16:00+05:30",
      stopLoss: 95,
      target: 110,
      entryMethodologyVersion: "paper-entry-v1",
      entryMarketDataSourceReference: "fixture:entry",
      entrySimulatedCharges: 12.5,
      status: "open",
      unrealizedPnl: null
    }
  });

  assert(open.statusLabel === "Open", "Active paper trade must display Open.");
  assert(
    open.contractLabel === "NIFTY · 2026-10-29 · 22,000 CALL" &&
      open.optionContract?.underlying === "NIFTY",
    "Detail presentation must expose stored option contract identity without symbol parsing."
  );
  assert(open.side === "BUY", "Buy paper trade must display BUY.");
  assert(open.pnlValue === null, "Open detail must not fabricate current P&L.");
  assert(
    open.marketDataNote?.includes("fresh market price"),
    "Open detail must explain why current P&L is unavailable."
  );
  assert(
    open.positionStats.some((item) => item.label === "Stop Loss"),
    "Open detail must use familiar Stop Loss wording."
  );
  assert(open.setupTitle === "Setup v7", "Setup version must be visible.");
  assert(open.setupSource === "Market Desk", "Setup source label must be preserved.");
  assert(open.journalLabel === "No notes yet", "Absent journal must stay explicit.");

  const closed = createPaperTradeDetailPresentation({
    ...baseTrade,
    request: {
      ...baseTrade.request,
      status: "completed"
    },
    position: {
      positionId: "paper-position-001",
      direction: "long",
      quantity: 50,
      entryPrice: 100,
      openedAt: "2026-10-05T09:16:00+05:30",
      stopLoss: 95,
      target: 110,
      entryMethodologyVersion: "paper-entry-v1",
      entryMarketDataSourceReference: "fixture:entry",
      entrySimulatedCharges: 10,
      status: "closed",
      closedAt: "2026-10-05T10:00:00+05:30",
      exitPrice: 110,
      exitReason: "target",
      exitMethodologyVersion: "paper-exit-v1",
      exitMarketDataSourceReference: "fixture:exit",
      grossRealizedPnl: 500,
      grossRealizedReturnPct: 10,
      exitSimulatedCharges: 10,
      totalSimulatedCharges: 20,
      netRealizedPnl: 480,
      netRealizedReturnPct: 9.6
    },
    journal: {
      status: "available",
      revision: 2,
      entries: [
        {
          id: "journal-001",
          paperFollowRequestId: "paper-request-001",
          opportunityVersionId: "opportunity-version-001",
          kind: "plan_note",
          note: "Entry only if momentum holds.",
          createdAt: "2026-10-05T09:10:00+05:30"
        },
        {
          id: "journal-002",
          paperFollowRequestId: "paper-request-001",
          opportunityVersionId: "opportunity-version-001",
          kind: "review_note",
          note: "Target reached without changing the plan.",
          createdAt: "2026-10-05T10:05:00+05:30"
        }
      ]
    }
  });

  assert(closed.statusLabel === "Closed", "Completed trade must display Closed.");
  assert(closed.pnlLabel === "Net P&L", "Closed trade must lead with Net P&L.");
  assert(
    closed.pnlValue?.includes("480.00"),
    "Closed trade must display net realized P&L."
  );
  assert(closed.pnlTone === "positive", "Positive net P&L must use positive tone.");
  assert(
    closed.positionStats.some(
      (item) => item.label === "Total charges" && item.value.includes("20.00")
    ),
    "Closed detail must expose simulated charges separately."
  );
  assert(closed.journalLabel === "2 trade notes", "Journal count must be simple and explicit.");
  assert(closed.journal[0]?.label === "Plan note", "Journal kind must use trader language.");
  assert(closed.journal[1]?.label === "Review note", "Review note must stay distinct.");
  assert(
    closed.journal.every((entry) => entry.time.endsWith("IST")),
    "Trader timestamps must be presented in IST."
  );

  const pending = createPaperTradeDetailPresentation({
    ...baseTrade,
    request: {
      ...baseTrade.request,
      status: "awaiting_market_data"
    },
    position: null
  });
  assert(
    pending.statusLabel === "Waiting for market data" &&
      pending.positionState === "none",
    "Awaiting-market-data state must remain understandable and position-free."
  );

  const componentSource = readFileSync(
    "src/components/paper-trading/paper-trade-detail-view.tsx",
    "utf8"
  );
  assert(
    componentSource.includes("PAPER / SIMULATED — NO BROKER EXECUTION"),
    "Paper detail UI must retain the exact simulation boundary."
  );
  assert(
    componentSource.includes("model.optionContract") &&
      componentSource.includes("instrumentHref(") &&
      componentSource.includes("readUnderlying("),
    "Paper detail navigation must derive workflow links from stored contract identity."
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
      `Paper detail UI must not expose jargon/raw failure text: ${forbidden}`
    );
  }

  console.log(
    "Paper trade detail presentation tests passed: stored option-contract identity/navigation, India-friendly status/levels, no fabricated open P&L, gross/charges/net closed accounting, setup history, journal labels, IST formatting and paper-only boundary verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
