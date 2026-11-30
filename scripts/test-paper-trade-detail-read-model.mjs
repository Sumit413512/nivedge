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
  join(tmpdir(), "nivedge-paper-trade-detail-")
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
      "src/modules/paper-trading/trade-detail-read-model.ts",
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
    `Paper trade detail compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperSetupSnapshot
  } = require(join(tempDir, "domain", "paper-setup-snapshot.js"));
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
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
    readPaperTradeDetail
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "trade-detail-read-model.js"
    )
  );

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

  const setupSnapshot = createPaperSetupSnapshot({
    snapshotVersion: "paper-setup-snapshot-v1",
    opportunityId: "opportunity-001",
    opportunityVersionId: "opportunity-version-001",
    opportunityVersionNumber: 4,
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
      evidenceId: "evidence-001",
      evidencedRecords: 3,
      eligibleRecords: 6,
      coverageRatio: 0.5,
      methodologyVersion: "evidence-v1",
      calculatedAt: "2026-10-05T09:10:00+05:30"
    },
    capturedAt: "2026-10-05T09:15:00+05:30"
  });

  const draftRequest = createPaperFollowRequest({
    id: "paper-detail-001",
    userId: "user-001",
    opportunityVersionId: setupSnapshot.opportunityVersionId,
    orderDraft: {
      instrument,
      side: "buy",
      quantity: 50,
      orderType: "market",
      productType: "intraday",
      validity: "day"
    },
    setupSnapshot,
    createdAt: setupSnapshot.capturedAt,
    expiresAt: "2026-10-05T15:00:00+05:30"
  });

  function tradingRepositoryFor(aggregate) {
    return {
      async findByRequestId() {
        return structuredClone(aggregate);
      },
      async listForUser() {
        return [structuredClone(aggregate)];
      },
      async findMutationReceipt() {
        return null;
      },
      async compareAndSet() {
        throw new Error("read model must not mutate trading repository");
      }
    };
  }

  function journalRepositoryFor(aggregate) {
    return {
      async findByRequestId() {
        return aggregate === null ? null : structuredClone(aggregate);
      },
      async listForUser() {
        return aggregate === null ? [] : [structuredClone(aggregate)];
      },
      async findMutationReceipt() {
        return null;
      },
      async compareAndSet() {
        throw new Error("read model must not mutate journal repository");
      }
    };
  }

  const pending = await readPaperTradeDetail(
    tradingRepositoryFor({
      request: draftRequest,
      position: null,
      revision: 1
    }),
    journalRepositoryFor(null),
    "user-001",
    draftRequest.id
  );

  assert(
    pending.status === "ok" &&
      pending.trade.request.status === "draft" &&
      pending.trade.setupSnapshot?.opportunityVersionNumber === 4 &&
      pending.trade.request.optionContract?.expiry === "2026-10-29" &&
      pending.trade.request.optionContract?.strike === 22000 &&
      pending.trade.request.optionContract?.optionSide === "call" &&
      pending.trade.position === null &&
      pending.trade.journal.status === "not_created" &&
      pending.trade.journal.revision === null &&
      pending.trade.journal.entries.length === 0,
    "Pending trade detail must expose canonical setup state without inventing a persisted journal."
  );

  const preparedRequest = preparePaperFollowForMarketData(
    draftRequest,
    "2026-10-05T09:15:30+05:30"
  );
  const entryEvidence = createPaperFillEvidence({
    paperFollowRequestId: preparedRequest.id,
    executionMode: "paper",
    methodologyVersion: "paper-entry-v1",
    marketDataSourceReference: "fixture:entry",
    referenceTimestamp: "2026-10-05T09:16:00+05:30",
    simulatedFillTimestamp: "2026-10-05T09:16:00.200+05:30",
    simulatedFillPrice: 100,
    quantity: 50,
    assumptions: ["Fixture entry."]
  });
  const opened = openPaperPosition({
    id: "paper-position-001",
    request: preparedRequest,
    plan: createPaperTradePlan({
      opportunityVersionId: preparedRequest.opportunityVersionId,
      direction: "long",
      quantity: 50,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    }),
    entryEvidence
  });

  let context = createPaperTradeContext(opened.request);
  context = appendPaperJournalEntry(context, {
    id: "journal-001",
    kind: "plan_note",
    note: "Paper entry taken after the setup remained valid.",
    createdAt: "2026-10-05T09:16:30+05:30"
  });
  context = appendPaperJournalEntry(context, {
    id: "journal-002",
    kind: "management_note",
    note: "Stop loss remains unchanged.",
    createdAt: "2026-10-05T09:30:00+05:30"
  });

  const openDetail = await readPaperTradeDetail(
    tradingRepositoryFor({
      request: opened.request,
      position: opened.position,
      revision: 3
    }),
    journalRepositoryFor({
      context,
      revision: 3
    }),
    "user-001",
    opened.request.id
  );

  assert(
    openDetail.status === "ok" &&
      openDetail.trade.tradingRevision === 3 &&
      openDetail.trade.position?.status === "open" &&
      openDetail.trade.position.entryPrice === 100 &&
      openDetail.trade.position.entrySimulatedCharges === 0 &&
      openDetail.trade.position.unrealizedPnl === null &&
      openDetail.trade.journal.status === "available" &&
      openDetail.trade.journal.revision === 3 &&
      openDetail.trade.journal.entries.length === 2 &&
      openDetail.trade.journal.entries[1].kind === "management_note",
    "Open detail must combine lifecycle, setup and journal state without fabricating a market mark."
  );

  const exitEvidence = createPaperFillEvidence({
    paperFollowRequestId: opened.request.id,
    executionMode: "paper",
    methodologyVersion: "paper-exit-v1",
    marketDataSourceReference: "fixture:exit",
    referenceTimestamp: "2026-10-05T10:00:00+05:30",
    simulatedFillTimestamp: "2026-10-05T10:00:00.200+05:30",
    simulatedFillPrice: 110,
    quantity: 50,
    assumptions: ["Fixture exit."]
  });
  const closed = closePaperPosition({
    request: opened.request,
    position: opened.position,
    exitEvidence,
    exitReason: "target"
  });

  const closedDetail = await readPaperTradeDetail(
    tradingRepositoryFor({
      request: closed.request,
      position: closed.position,
      revision: 4
    }),
    journalRepositoryFor({ context, revision: 3 }),
    "user-001",
    closed.request.id
  );

  assert(
    closedDetail.status === "ok" &&
      closedDetail.trade.position?.status === "closed" &&
      closedDetail.trade.position.exitReason === "target" &&
      closedDetail.trade.position.grossRealizedPnl === 500 &&
      closedDetail.trade.position.totalSimulatedCharges === 0 &&
      closedDetail.trade.position.netRealizedPnl === 500 &&
      closedDetail.trade.position.exitMarketDataSourceReference === "fixture:exit",
    "Closed detail must reuse centralized accounting and preserve exit provenance."
  );

  let journalReads = 0;
  const notFound = await readPaperTradeDetail(
    {
      async findByRequestId() {
        return null;
      },
      async listForUser() {
        return [];
      },
      async findMutationReceipt() {
        return null;
      },
      async compareAndSet() {
        throw new Error("must not mutate");
      }
    },
    {
      async findByRequestId() {
        journalReads += 1;
        return null;
      },
      async listForUser() {
        return [];
      },
      async findMutationReceipt() {
        return null;
      },
      async compareAndSet() {
        throw new Error("must not mutate");
      }
    },
    "user-001",
    "missing-request"
  );
  assert(
    notFound.status === "not_found" && journalReads === 0,
    "Missing lifecycle state must return not_found without probing journal state."
  );

  await assertTypeError(
    () =>
      readPaperTradeDetail(
        tradingRepositoryFor({
          request: { ...draftRequest, userId: "user-002" },
          position: null,
          revision: 1
        }),
        journalRepositoryFor(null),
        "user-001",
        draftRequest.id
      ),
    /outside the requested owner\/request scope/
  );

  await assertTypeError(
    () =>
      readPaperTradeDetail(
        tradingRepositoryFor({
          request: opened.request,
          position: opened.position,
          revision: 3
        }),
        journalRepositoryFor({
          context: { ...context, userId: "user-002" },
          revision: 3
        }),
        "user-001",
        opened.request.id
      ),
    /identity must match/
  );

  await assertTypeError(
    () =>
      readPaperTradeDetail(
        tradingRepositoryFor({
          request: draftRequest,
          position: null,
          revision: 0
        }),
        journalRepositoryFor(null),
        "user-001",
        draftRequest.id
      ),
    /tradingRevision must be a positive safe integer/
  );

  const source = readFileSync(
    "src/modules/paper-trading/trade-detail-read-model.ts",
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
      `Paper trade detail read model must remain read-only/provider-neutral: ${forbidden}`
    );
  }

  console.log(
    "Paper trade detail tests passed: owner-scoped durable option-contract projection, lifecycle/setup/journal composition, explicit missing-journal state, centralized closed accounting, no fake unrealized mark, cross-repository consistency and read-only isolation verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
