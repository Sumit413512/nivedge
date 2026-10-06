import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function assertTypeError(action, expectedMessage) {
  let thrown = null;
  try {
    await action();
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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-paper-read-loader-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/modules/paper-trading/read-loader.ts",
      "src/modules/paper-trading/in-memory-repository.ts",
      "src/modules/paper-trading/in-memory-journal-repository.ts",
      "src/modules/paper-trading/commands.ts",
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
    `Paper read-loader compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    loadPaperTradePortfolio,
    loadPaperTradeDetail
  } = require(
    join(tempDir, "modules", "paper-trading", "read-loader.js")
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
  const {
    planCreatePaperTradingMutation,
    planPreparePaperTradingMutation,
    planOpenPaperTradingMutation,
    applyPaperTradingMutation
  } = require(
    join(tempDir, "modules", "paper-trading", "commands.js")
  );
  const {
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));

  const tradingRepository = new InMemoryPaperTradingRepository();
  const journalRepository = new InMemoryPaperJournalRepository();

  async function apply(mutation, label) {
    const result = await applyPaperTradingMutation(
      tradingRepository,
      mutation
    );
    assert(result.status === "applied", `${label} must apply.`);
    return result.aggregate;
  }

  const draft = await apply(
    planCreatePaperTradingMutation({
      mutationId: "loader-create-001",
      request: {
        id: "paper-loader-001",
        userId: "user-001",
        opportunityVersionId: "opportunity-loader-001",
        orderDraft: {
          instrument: {
            market: "NFO",
            symbol: "NIFTY26OCT22000CE",
            instrumentId: "NFO:NIFTY26OCT22000CE"
          },
          side: "buy",
          quantity: 50,
          orderType: "limit",
          productType: "intraday",
          validity: "day",
          limitPrice: 100
        },
        createdAt: "2026-10-05T09:15:00+05:30",
        expiresAt: "2026-10-05T15:30:00+05:30"
      }
    }),
    "Create"
  );

  const prepared = await apply(
    planPreparePaperTradingMutation(draft, {
      mutationId: "loader-prepare-001",
      preparedAt: "2026-10-05T09:16:00+05:30"
    }),
    "Prepare"
  );

  const opened = await apply(
    planOpenPaperTradingMutation(prepared, {
      mutationId: "loader-open-001",
      positionId: "paper-loader-position-001",
      plan: {
        opportunityVersionId: prepared.request.opportunityVersionId,
        direction: "long",
        quantity: 50,
        intendedEntry: 100,
        stopLoss: 95,
        target: 110
      },
      entryEvidence: createPaperFillEvidence({
        paperFollowRequestId: prepared.request.id,
        executionMode: "paper",
        methodologyVersion: "paper-loader-entry-v1",
        marketDataSourceReference: "fixture:loader-entry",
        referenceTimestamp: "2026-10-05T09:17:00+05:30",
        simulatedFillTimestamp: "2026-10-05T09:17:00.100+05:30",
        simulatedFillPrice: 101,
        quantity: 50,
        assumptions: ["Loader fixture paper fill."]
      })
    }),
    "Open"
  );

  const policy = {
    methodologyVersion: "paper-loader-mark-v1",
    freshnessPolicy: {
      policyReference: "paper-loader-freshness-v1",
      maxAgeMs: 300_000,
      maxFutureSkewMs: 1_000
    }
  };

  const blockedSource = {
    status: "persistence_unavailable",
    reason: "environment_unverified"
  };

  const blockedPortfolio = await loadPaperTradePortfolio(
    blockedSource,
    { userId: "user-001" },
    "2026-10-05T10:00:00+05:30"
  );
  assert(
    blockedPortfolio.status === "persistence_unavailable" &&
      blockedPortfolio.reason === "environment_unverified",
    "Unverified persistence must remain explicit and must not synthesize an empty portfolio."
  );

  const blockedDetail = await loadPaperTradeDetail(
    blockedSource,
    { userId: "user-001" },
    opened.request.id
  );
  assert(
    blockedDetail.status === "persistence_unavailable",
    "Detail loading must preserve the persistence gate."
  );

  const noMarketSource = {
    status: "ready",
    tradingRepository,
    journalRepository,
    marketData: { status: "unavailable" },
    portfolioPolicy: policy
  };

  const noMarketPortfolio = await loadPaperTradePortfolio(
    noMarketSource,
    { userId: "user-001" },
    "2026-10-05T10:00:00+05:30"
  );
  assert(
    noMarketPortfolio.status === "ok" &&
      noMarketPortfolio.marketDataStatus === "unavailable",
    "Ready persistence with missing market data must still return a real portfolio with explicit market-data status."
  );
  assert(
    noMarketPortfolio.portfolio.openTrades.length === 1 &&
      noMarketPortfolio.portfolio.openTrades[0].mark.status ===
        "market_data_unavailable" &&
      noMarketPortfolio.portfolio.summary.netTotalPnlToDate === null,
    "Missing market data must never fabricate open P&L."
  );

  let quoteReads = 0;
  const liveSource = {
    ...noMarketSource,
    marketData: {
      status: "available",
      provider: {
        async readQuote(instrument) {
          quoteReads += 1;
          return {
            instrument,
            sourceReference: "fixture:loader-fresh",
            observedAt: "2026-10-05T09:59:00+05:30",
            receivedAt: "2026-10-05T09:59:00.100+05:30",
            lastPrice: 104,
            bid: 103.9,
            ask: 104.1
          };
        }
      }
    }
  };

  const livePortfolio = await loadPaperTradePortfolio(
    liveSource,
    { userId: "user-001" },
    "2026-10-05T10:00:00+05:30"
  );
  assert(
    livePortfolio.status === "ok" &&
      livePortfolio.marketDataStatus === "available" &&
      livePortfolio.portfolio.openTrades[0].mark.status === "fresh",
    "Available market provider must flow through the existing freshness-bound portfolio read model."
  );
  assert(
    quoteReads === 1,
    "Portfolio loader must not duplicate market reads for one open paper position."
  );

  const detail = await loadPaperTradeDetail(
    liveSource,
    { userId: "user-001" },
    opened.request.id
  );
  assert(
    detail.status === "ok" &&
      detail.trade.userId === "user-001" &&
      detail.trade.request.requestId === opened.request.id &&
      detail.trade.journal.status === "not_created",
    "Owner-scoped detail loader must compose the existing detail read model without inventing journal data."
  );
  assert(
    quoteReads === 1,
    "Detail loading must not perform a market-data read."
  );

  const crossUser = await loadPaperTradeDetail(
    liveSource,
    { userId: "user-002" },
    opened.request.id
  );
  assert(
    crossUser.status === "not_found",
    "Cross-user detail access must stay masked as not_found by owner-scoped repositories."
  );

  await assertTypeError(
    () =>
      loadPaperTradePortfolio(
        liveSource,
        { userId: "   " },
        "2026-10-05T10:00:00+05:30"
      ),
    /userId/
  );
  await assertTypeError(
    () =>
      loadPaperTradeDetail(
        liveSource,
        { userId: "user-001" },
        "   "
      ),
    /requestId/
  );

  const source = readFileSync(
    "src/modules/paper-trading/read-loader.ts",
    "utf8"
  );
  for (const forbidden of [
    "createSupabase",
    "supabase.",
    "getVerifiedIdentity",
    "requireVerifiedIdentity",
    "cookies(",
    "headers(",
    "Date.now",
    "Math.random",
    "fetch(",
    "submitOrder("
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper read loader must remain source/auth/provider neutral: ${forbidden}`
    );
  }

  assert(
    source.includes("persistence_unavailable") &&
      source.includes("marketDataStatus") &&
      source.includes("PaperTradeReadScope"),
    "Read loader must keep persistence, market-data and verified-user scope explicit."
  );

  console.log(
    "Paper trade read-loader tests passed: explicit persistence gate, injected owner scope, fresh/unavailable market-data behavior, no fake P&L, detail not_found masking, single market read and no Supabase/auth side effects verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
