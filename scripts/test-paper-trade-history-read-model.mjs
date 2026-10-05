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

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-trade-history-")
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
      "src/modules/paper-trading/trade-history-read-model.ts",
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
    `Paper trade history compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperSetupSnapshot
  } = require(join(tempDir, "domain", "paper-setup-snapshot.js"));
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    cancelPaperFollowRequest,
    expirePaperFollowRequest,
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    createPaperTradeContext,
    appendPaperJournalEntry
  } = require(join(tempDir, "domain", "paper-trade-context.js"));
  const {
    createPaperTradePlan,
    openPaperPosition,
    closePaperPosition
  } = require(join(tempDir, "domain", "paper-trading.js"));
  const {
    readPaperTradeHistory
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "trade-history-read-model.js"
    )
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  function snapshot(id, createdAt) {
    return createPaperSetupSnapshot({
      snapshotVersion: "paper-setup-snapshot-v1",
      opportunityId: `opportunity-${id}`,
      opportunityVersionId: `opportunity-version-${id}`,
      opportunityVersionNumber: 2,
      instrument,
      direction: "long",
      executionMode: "live",
      publishedAt: "2026-10-05T09:00:00+05:30",
      validUntil: "2026-10-05T15:30:00+05:30",
      source: {
        expertProfileId: "expert-001",
        displayName: "A. Trader",
        organizationName: "Example Research",
        legalName: "Example Research Private Limited",
        registrationType: "research_analyst",
        registrationNumber: "INH000000001",
        registrationStatus: "active",
        publicationPermission: "allowed",
        sourceLabel: "Example Research"
      },
      evidence: {
        evidenceId: `evidence-${id}`,
        evidencedRecords: 2,
        eligibleRecords: 4,
        coverageRatio: 0.5,
        methodologyVersion: "evidence-v1",
        calculatedAt: "2026-10-05T09:05:00+05:30"
      },
      capturedAt: createdAt
    });
  }

  function request(id, createdAt, expiresAt) {
    const setup = snapshot(id, createdAt);
    return createPaperFollowRequest({
      id: `paper-${id}`,
      userId: "user-001",
      opportunityVersionId: setup.opportunityVersionId,
      orderDraft: {
        instrument,
        side: "buy",
        quantity: 50,
        orderType: "market",
        productType: "intraday",
        validity: "day"
      },
      setupSnapshot: setup,
      createdAt,
      expiresAt
    });
  }

  const draft = request(
    "draft",
    "2026-10-05T09:10:00+05:30",
    "2026-10-05T12:00:00+05:30"
  );
  const awaiting = preparePaperFollowForMarketData(
    request(
      "awaiting",
      "2026-10-05T09:20:00+05:30",
      "2026-10-05T12:00:00+05:30"
    ),
    "2026-10-05T09:21:00+05:30"
  );
  const cancelled = cancelPaperFollowRequest(
    request(
      "cancelled",
      "2026-10-05T09:30:00+05:30",
      "2026-10-05T12:00:00+05:30"
    ),
    "2026-10-05T09:35:00+05:30"
  );
  const expired = expirePaperFollowRequest(
    request(
      "expired",
      "2026-10-05T09:40:00+05:30",
      "2026-10-05T09:50:00+05:30"
    ),
    "2026-10-05T09:50:00+05:30"
  );

  function openTrade(id, createdAt, fillAt, entryPrice) {
    const prepared = preparePaperFollowForMarketData(
      request(id, createdAt, "2026-10-05T15:00:00+05:30"),
      createdAt
    );
    return openPaperPosition({
      id: `position-${id}`,
      request: prepared,
      plan: createPaperTradePlan({
        opportunityVersionId: prepared.opportunityVersionId,
        direction: "long",
        quantity: 50,
        intendedEntry: entryPrice,
        stopLoss: entryPrice - 5,
        target: entryPrice + 10
      }),
      entryEvidence: createPaperFillEvidence({
        paperFollowRequestId: prepared.id,
        executionMode: "paper",
        methodologyVersion: "paper-entry-v1",
        marketDataSourceReference: `fixture:entry:${id}`,
        referenceTimestamp: fillAt,
        simulatedFillTimestamp: fillAt,
        simulatedFillPrice: entryPrice,
        quantity: 50,
        assumptions: ["Fixture paper entry."]
      })
    });
  }

  const opened = openTrade(
    "open",
    "2026-10-05T09:55:00+05:30",
    "2026-10-05T10:00:00+05:30",
    100
  );

  const closeBase = openTrade(
    "closed",
    "2026-10-05T10:30:00+05:30",
    "2026-10-05T10:35:00+05:30",
    100
  );
  const closed = closePaperPosition({
    request: closeBase.request,
    position: closeBase.position,
    exitEvidence: createPaperFillEvidence({
      paperFollowRequestId: closeBase.request.id,
      executionMode: "paper",
      methodologyVersion: "paper-exit-v1",
      marketDataSourceReference: "fixture:exit:closed",
      referenceTimestamp: "2026-10-05T11:00:00+05:30",
      simulatedFillTimestamp: "2026-10-05T11:00:00+05:30",
      simulatedFillPrice: 110,
      quantity: 50,
      assumptions: ["Fixture paper exit."]
    }),
    exitReason: "target"
  });

  const tradingAggregates = [
    { request: draft, position: null, revision: 1 },
    { request: awaiting, position: null, revision: 2 },
    { request: cancelled, position: null, revision: 2 },
    { request: expired, position: null, revision: 2 },
    { request: opened.request, position: opened.position, revision: 3 },
    { request: closed.request, position: closed.position, revision: 4 }
  ];

  let openContext = createPaperTradeContext(opened.request);
  openContext = appendPaperJournalEntry(openContext, {
    id: "open-note-1",
    kind: "plan_note",
    note: "Entry followed the original paper plan.",
    createdAt: "2026-10-05T10:01:00+05:30"
  });
  openContext = appendPaperJournalEntry(openContext, {
    id: "open-note-2",
    kind: "management_note",
    note: "Stop remains unchanged.",
    createdAt: "2026-10-05T10:10:00+05:30"
  });

  let closedContext = createPaperTradeContext(closed.request);
  closedContext = appendPaperJournalEntry(closedContext, {
    id: "closed-note-1",
    kind: "review_note",
    note: "Target reached in paper mode.",
    createdAt: "2026-10-05T11:01:00+05:30"
  });

  const journalAggregates = [
    { context: openContext, revision: 3 },
    { context: closedContext, revision: 2 }
  ];

  function tradingRepository(rows = tradingAggregates) {
    return {
      async findByRequestId() {
        throw new Error("history read model must use bulk listForUser");
      },
      async listForUser() {
        return structuredClone(rows);
      },
      async findMutationReceipt() {
        return null;
      },
      async compareAndSet() {
        throw new Error("history read model must not mutate trading state");
      }
    };
  }

  function journalRepository(rows = journalAggregates) {
    return {
      async findByRequestId() {
        throw new Error("history read model must use bulk listForUser");
      },
      async listForUser() {
        return structuredClone(rows);
      },
      async findMutationReceipt() {
        return null;
      },
      async compareAndSet() {
        throw new Error("history read model must not mutate journal state");
      }
    };
  }

  const history = await readPaperTradeHistory(
    tradingRepository(),
    journalRepository(),
    "user-001"
  );

  assert(
    history.summary.totalTrades === 6 &&
      history.summary.draftTrades === 1 &&
      history.summary.awaitingMarketDataTrades === 1 &&
      history.summary.openTrades === 1 &&
      history.summary.closedTrades === 1 &&
      history.summary.cancelledTrades === 1 &&
      history.summary.expiredTrades === 1,
    "History summary must count every paper lifecycle state exactly once."
  );
  assert(
    history.summary.journaledTrades === 2 &&
      history.summary.journalEntries === 3,
    "History summary must report persisted journal coverage without inventing journals."
  );
  assert(
    history.summary.grossRealizedPnl === 500 &&
      history.summary.simulatedCharges === 0 &&
      history.summary.netRealizedPnl === 500,
    "History summary must reuse centralized closed accounting."
  );

  assert(
    history.trades.map((row) => row.requestId).join(",") ===
      "paper-closed,paper-open,paper-expired,paper-cancelled,paper-awaiting,paper-draft",
    "History rows must be deterministic newest-first by latest lifecycle activity."
  );

  const openRow = history.trades.find(
    (row) => row.requestId === opened.request.id
  );
  assert(
    openRow?.status === "active" &&
      openRow.position?.status === "open" &&
      openRow.position.unrealizedPnl === null &&
      openRow.setup?.sourceLabel === "Example Research" &&
      openRow.journal.status === "available" &&
      openRow.journal.noteCount === 2 &&
      openRow.journal.latestEntryKind === "management_note" &&
      openRow.journal.latestEntryAt === "2026-10-05T10:10:00+05:30",
    "Open history row must expose setup/journal context without fabricating current P&L."
  );

  const closedRow = history.trades.find(
    (row) => row.requestId === closed.request.id
  );
  assert(
    closedRow?.position?.status === "closed" &&
      closedRow.position.exitReason === "target" &&
      closedRow.position.grossRealizedPnl === 500 &&
      closedRow.position.netRealizedPnl === 500 &&
      closedRow.journal.noteCount === 1,
    "Closed history row must expose centralized realized accounting and journal summary."
  );

  const draftRow = history.trades.find(
    (row) => row.requestId === draft.id
  );
  assert(
    draftRow?.journal.status === "not_created" &&
      draftRow.journal.revision === null &&
      draftRow.journal.noteCount === 0 &&
      draftRow.position === null,
    "Missing journals must remain explicitly not_created."
  );

  const empty = await readPaperTradeHistory(
    tradingRepository([]),
    journalRepository([]),
    "user-001"
  );
  assert(
    empty.summary.totalTrades === 0 &&
      empty.summary.grossRealizedPnl === 0 &&
      empty.trades.length === 0,
    "Empty history must return a valid zero summary."
  );

  await assertTypeError(
    () =>
      readPaperTradeHistory(
        tradingRepository([
          tradingAggregates[0],
          tradingAggregates[0]
        ]),
        journalRepository([]),
        "user-001"
      ),
    /Duplicate paper trade history requestId/
  );

  await assertTypeError(
    () =>
      readPaperTradeHistory(
        tradingRepository(),
        journalRepository([
          journalAggregates[0],
          journalAggregates[0]
        ]),
        "user-001"
      ),
    /Duplicate paper journal history requestId/
  );

  await assertTypeError(
    () =>
      readPaperTradeHistory(
        tradingRepository(),
        journalRepository([
          {
            context: {
              ...openContext,
              paperFollowRequestId: "orphan-request"
            },
            revision: 1
          }
        ]),
        "user-001"
      ),
    /no matching lifecycle aggregate/
  );

  await assertTypeError(
    () =>
      readPaperTradeHistory(
        tradingRepository([
          {
            ...tradingAggregates[0],
            request: {
              ...draft,
              userId: "user-002"
            }
          }
        ]),
        journalRepository([]),
        "user-001"
      ),
    /aggregate userId must match/
  );

  await assertTypeError(
    () =>
      readPaperTradeHistory(
        tradingRepository([tradingAggregates[4]]),
        journalRepository([
          {
            context: {
              ...openContext,
              userId: "user-002"
            },
            revision: 3
          }
        ]),
        "user-001"
      ),
    /identity must match/
  );

  const source = readFileSync(
    "src/modules/paper-trading/trade-history-read-model.ts",
    "utf8"
  );
  for (const forbidden of [
    "compareAndSet(",
    "readQuote(",
    "readFreshMarketQuote(",
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "Date.now",
    "Math.random"
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper trade history read model must remain provider-neutral and read-only: ${forbidden}`
    );
  }

  console.log(
    "Paper trade history tests passed: all lifecycle states, deterministic ordering, canonical setup context, journal summaries, centralized closed accounting, missing-journal semantics, owner/orphan/duplicate guards and provider-neutral isolation verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
