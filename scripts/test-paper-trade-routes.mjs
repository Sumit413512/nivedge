import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-trade-routes-")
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
      "src/modules/paper-trading/route-controller.ts",
      "src/modules/paper-trading/in-memory-repository.ts",
      "src/modules/paper-trading/in-memory-journal-repository.ts",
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
    `Paper route-controller compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    loadPaperTradesRoute,
    loadPaperTradeDetailRoute
  } = require(
    join(tempDir, "modules", "paper-trading", "route-controller.js")
  );
  const {
    InMemoryPaperTradingRepository
  } = require(
    join(tempDir, "modules", "paper-trading", "in-memory-repository.js")
  );
  const {
    InMemoryPaperJournalRepository
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "in-memory-journal-repository.js"
    )
  );

  let blockedIdentityCalls = 0;
  let blockedClockCalls = 0;
  const blockedRuntime = {
    source: {
      status: "persistence_unavailable",
      reason: "environment_unverified"
    },
    async requireIdentity() {
      blockedIdentityCalls += 1;
      throw new Error("Identity must not be called while persistence is blocked.");
    },
    now() {
      blockedClockCalls += 1;
      throw new Error("Clock must not be called while persistence is blocked.");
    }
  };

  const blockedPortfolio = await loadPaperTradesRoute(blockedRuntime);
  assert(
    blockedPortfolio.status === "persistence_unavailable" &&
      blockedPortfolio.reason === "environment_unverified",
    "Blocked Paper Trades route must preserve the explicit persistence gate."
  );
  assert(
    blockedIdentityCalls === 0 && blockedClockCalls === 0,
    "Persistence-unavailable route must return before auth or clock access."
  );

  const blockedDetail = await loadPaperTradeDetailRoute(
    blockedRuntime,
    "paper-request-does-not-matter"
  );
  assert(
    blockedDetail.status === "persistence_unavailable" &&
      blockedIdentityCalls === 0 &&
      blockedClockCalls === 0,
    "Blocked detail route must not probe authentication or time."
  );

  const tradingRepository = new InMemoryPaperTradingRepository();
  const journalRepository = new InMemoryPaperJournalRepository();
  let readyIdentityCalls = 0;
  let readyClockCalls = 0;
  const readyRuntime = {
    source: {
      status: "ready",
      tradingRepository,
      journalRepository,
      marketData: { status: "unavailable" },
      portfolioPolicy: {
        methodologyVersion: "paper-route-mark-v1",
        freshnessPolicy: {
          policyReference: "paper-route-freshness-v1",
          maxAgeMs: 300_000,
          maxFutureSkewMs: 1_000
        }
      }
    },
    async requireIdentity() {
      readyIdentityCalls += 1;
      return { userId: "route-test-user-001" };
    },
    now() {
      readyClockCalls += 1;
      return "2026-10-06T12:30:00+05:30";
    }
  };

  const readyPortfolio = await loadPaperTradesRoute(readyRuntime);
  assert(
    readyPortfolio.status === "ok" &&
      readyPortfolio.marketDataStatus === "unavailable" &&
      readyPortfolio.portfolio.openTrades.length === 0 &&
      readyPortfolio.portfolio.closedTrades.length === 0,
    "Ready route must load the real owner-scoped empty repository without synthesizing trades."
  );
  assert(
    readyIdentityCalls === 1 && readyClockCalls === 1,
    "Ready portfolio route must require identity exactly once and inject one evaluation time."
  );

  const missingDetail = await loadPaperTradeDetailRoute(
    readyRuntime,
    "missing-paper-request"
  );
  assert(
    missingDetail.status === "not_found",
    "Ready detail route must preserve owner-scoped not_found masking."
  );
  assert(
    readyIdentityCalls === 2 && readyClockCalls === 1,
    "Detail route must require verified identity but must not read the portfolio clock."
  );

  const controllerSource = readFileSync(
    "src/modules/paper-trading/route-controller.ts",
    "utf8"
  );
  const runtimeSource = readFileSync(
    "src/modules/paper-trading/route-runtime.ts",
    "utf8"
  );
  const listPage = readFileSync(
    "src/app/paper-trades/page.tsx",
    "utf8"
  );
  const detailPage = readFileSync(
    "src/app/paper-trades/[requestId]/page.tsx",
    "utf8"
  );
  const routeState = readFileSync(
    "src/app/paper-trades/paper-trade-route-state.tsx",
    "utf8"
  );
  const header = readFileSync(
    "src/components/site-header.tsx",
    "utf8"
  );
  const listView = readFileSync(
    "src/components/paper-trading/paper-trade-list-view.tsx",
    "utf8"
  );

  for (const forbidden of [
    "createSupabase",
    "supabase.",
    "cookies(",
    "headers(",
    "getVerifiedIdentity",
    "requireVerifiedIdentity"
  ]) {
    assert(
      !controllerSource.includes(forbidden),
      `Route controller must stay persistence/auth neutral: ${forbidden}`
    );
  }

  assert(
    runtimeSource.includes('status: "persistence_unavailable"') &&
      runtimeSource.includes('reason: "environment_unverified"') &&
      runtimeSource.includes("requireVerifiedIdentity"),
    "Current route runtime must fail closed while retaining the future verified-identity hook."
  );
  assert(
    !runtimeSource.includes("InMemoryPaperTradingRepository") &&
      !runtimeSource.includes("InMemoryPaperJournalRepository") &&
      !runtimeSource.includes("cnpsvfpcxbrygynihlxs"),
    "Production route runtime must not mount fake repositories or the contaminated Supabase project."
  );

  assert(
    listPage.includes("loadPaperTradesRoute") &&
      listPage.includes("PaperTradeListView") &&
      listPage.includes("AuthenticationRequiredError"),
    "Paper Trades list route must use the guarded controller, verified-auth failure state and existing presentation."
  );
  assert(
    detailPage.includes("loadPaperTradeDetailRoute") &&
      detailPage.includes("notFound()") &&
      detailPage.includes("PaperTradeDetailView"),
    "Paper Trade detail route must use guarded owner-scoped loading and preserve not_found masking."
  );

  for (const source of [listPage, detailPage]) {
    assert(
      !/userId\s*:\s*["'`]/.test(source) &&
        !source.includes("searchParams") &&
        !source.includes("?userId="),
      "Paper Trade routes must never choose ownership from a hard-coded or user-supplied user ID."
    );
  }

  assert(
    routeState.includes("Paper Trades are not available yet.") &&
      routeState.includes("No sample positions or made-up P&L") &&
      routeState.includes("PAPER / SIMULATED — NO BROKER EXECUTION"),
    "Unavailable route state must be honest and retain the paper-only boundary."
  );
  assert(
    header.includes('["Paper Trades", "/paper-trades"]'),
    "Primary navigation must expose the Paper Trades route."
  );
  assert(
    listView.includes("/paper-trades/${encodeURIComponent(trade.requestId)}") &&
      listView.includes("View details →"),
    "Real Paper Trade rows must link to their owner-scoped detail route."
  );

  console.log(
    "Paper Trade route tests passed: persistence-first gating, zero auth access while blocked, verified identity when ready, owner-scoped not_found masking, honest unavailable UI, navigation and detail links verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
