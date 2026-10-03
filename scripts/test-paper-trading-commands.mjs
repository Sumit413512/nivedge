import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertTypeError(action, expectedMessage) {
  let thrown = null;
  try {
    action();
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
  join(tmpdir(), "nivedge-paper-commands-")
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
    `Paper command test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    planCreatePaperTradingMutation,
    planPreparePaperTradingMutation,
    planCancelPaperTradingMutation,
    planExpirePaperTradingMutation,
    planOpenPaperTradingMutation,
    planClosePaperTradingMutation,
    markPaperTradingAggregate,
    applyPaperTradingMutation
  } = require(
    join(tempDir, "modules", "paper-trading", "commands.js")
  );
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
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    createPaperTradePlan
  } = require(join(tempDir, "domain", "paper-trading.js"));

  const repository = new InMemoryPaperTradingRepository();

  const createMutation = planCreatePaperTradingMutation({
    mutationId: "cmd-create-001",
    request: {
      id: "paper-command-001",
      userId: "user-001",
      opportunityVersionId: "opportunity-version-001",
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
      createdAt: "2026-10-03T09:15:00+05:30",
      expiresAt: "2026-10-03T15:30:00+05:30"
    }
  });

  assert(
    createMutation.expectedRevision === null &&
      createMutation.nextRequest.status === "draft" &&
      createMutation.nextPosition === null,
    "Create planner must produce a create-only draft mutation."
  );
  assert(
    createMutation.operationFingerprint?.startsWith(
      "paper-trading-operation-v1:"
    ),
    "Create planner must emit a versioned operation fingerprint."
  );

  const created = await applyPaperTradingMutation(
    repository,
    createMutation
  );
  assert(
    created.status === "applied" &&
      created.aggregate.revision === 1,
    "Planned create mutation must apply at revision 1."
  );

  const createReplay = await applyPaperTradingMutation(
    repository,
    createMutation
  );
  assert(
    createReplay.status === "already_applied" &&
      createReplay.aggregate.revision === 1,
    "Replaying the exact planned create mutation must be idempotent."
  );

  const prepareMutation = planPreparePaperTradingMutation(
    created.aggregate,
    {
      mutationId: "cmd-prepare-001",
      preparedAt: "2026-10-03T09:16:00+05:30"
    }
  );
  const prepareMutationSameOperation =
    planPreparePaperTradingMutation(
      created.aggregate,
      {
        mutationId: "cmd-prepare-retry-id",
        preparedAt: "2026-10-03T09:16:00+05:30"
      }
    );
  assert(
    prepareMutation.operationFingerprint ===
      prepareMutationSameOperation.operationFingerprint,
    "Operation fingerprint must be independent of mutationId."
  );
  assert(
    prepareMutation.expectedRevision === 1 &&
      prepareMutation.nextRequest.status ===
        "awaiting_market_data",
    "Prepare planner must bind the current aggregate revision."
  );

  const prepared = await applyPaperTradingMutation(
    repository,
    prepareMutation
  );
  assert(
    prepared.status === "applied" &&
      prepared.aggregate.revision === 2,
    "Prepare mutation must advance revision 1 -> 2."
  );

  const prepareReplay = await applyPaperTradingMutation(
    repository,
    prepareMutation
  );
  assert(
    prepareReplay.status === "already_applied" &&
      prepareReplay.aggregate.revision === 2,
    "Replaying the exact planned prepare mutation must be idempotent."
  );

  const plan = createPaperTradePlan({
    opportunityVersionId:
      prepared.aggregate.request.opportunityVersionId,
    direction: "long",
    quantity: 50,
    intendedEntry: 100,
    stopLoss: 95,
    target: 110
  });

  const entryEvidence = createPaperFillEvidence({
    paperFollowRequestId: prepared.aggregate.request.id,
    executionMode: "paper",
    methodologyVersion: "paper-fill-v1",
    marketDataSourceReference:
      "market-feed:nfo:nifty:2026-10-03",
    referenceTimestamp: "2026-10-03T09:16:00+05:30",
    simulatedFillTimestamp: "2026-10-03T09:16:01+05:30",
    simulatedFillPrice: 101,
    quantity: 50,
    assumptions: ["Full-position paper entry."]
  });

  const openMutation = planOpenPaperTradingMutation(
    prepared.aggregate,
    {
      mutationId: "cmd-open-001",
      positionId: "paper-position-command-001",
      plan,
      entryEvidence
    }
  );

  const competingCancelMutation =
    planCancelPaperTradingMutation(
      prepared.aggregate,
      {
        mutationId: "cmd-cancel-competing-001",
        cancelledAt: "2026-10-03T09:17:00+05:30"
      }
    );

  const opened = await applyPaperTradingMutation(
    repository,
    openMutation
  );
  assert(
    opened.status === "applied" &&
      opened.aggregate.revision === 3 &&
      opened.aggregate.request.status === "active" &&
      opened.aggregate.position?.status === "open",
    "Open planner must atomically create the active/open aggregate."
  );

  const staleCompetingCancel =
    await applyPaperTradingMutation(
      repository,
      competingCancelMutation
    );
  assert(
    staleCompetingCancel.status === "conflict" &&
      staleCompetingCancel.currentRevision === 3,
    "A competing mutation planned from the same old revision must lose through CAS."
  );

  const markResult = markPaperTradingAggregate(
    opened.aggregate,
    {
      positionId: opened.aggregate.position.id,
      methodologyVersion: "paper-mark-v1",
      marketDataSourceReference:
        "market-feed:nfo:nifty:2026-10-03",
      markedAt: "2026-10-03T09:20:00+05:30",
      markPrice: 104
    }
  );
  assert(
    markResult.revision === 3 &&
      markResult.mark.unrealizedPnl === 150 &&
      markResult.mark.exitTrigger === "none",
    "Read-only mark planner must retain aggregate revision and domain P&L."
  );

  const exitEvidence = createPaperFillEvidence({
    paperFollowRequestId: opened.aggregate.request.id,
    executionMode: "paper",
    methodologyVersion: "paper-exit-v1",
    marketDataSourceReference:
      "market-feed:nfo:nifty:2026-10-03",
    referenceTimestamp: "2026-10-03T09:29:59+05:30",
    simulatedFillTimestamp: "2026-10-03T09:30:00+05:30",
    simulatedFillPrice: 109,
    quantity: 50,
    assumptions: ["Full-position paper exit."]
  });

  const closeMutation = planClosePaperTradingMutation(
    opened.aggregate,
    {
      mutationId: "cmd-close-001",
      exitEvidence,
      exitReason: "manual"
    }
  );
  const closed = await applyPaperTradingMutation(
    repository,
    closeMutation
  );
  assert(
    closed.status === "applied" &&
      closed.aggregate.revision === 4 &&
      closed.aggregate.request.status === "completed" &&
      closed.aggregate.position?.status === "closed" &&
      closed.aggregate.position.realizedPnl === 400,
    "Close planner must retain domain-derived realized P&L and complete atomically."
  );

  const closeReplay = await applyPaperTradingMutation(
    repository,
    closeMutation
  );
  assert(
    closeReplay.status === "already_applied" &&
      closeReplay.aggregate.revision === 4,
    "Replaying the exact planned close mutation must be idempotent."
  );

  const terminalRepository =
    new InMemoryPaperTradingRepository();

  const cancelCreate = planCreatePaperTradingMutation({
    mutationId: "cmd-terminal-create-cancel-001",
    request: {
      ...createMutation.nextRequest,
      id: "paper-command-cancel-001"
    }
  });
  const cancelCreated = await applyPaperTradingMutation(
    terminalRepository,
    cancelCreate
  );
  const cancelMutation = planCancelPaperTradingMutation(
    cancelCreated.aggregate,
    {
      mutationId: "cmd-terminal-cancel-001",
      cancelledAt: "2026-10-03T10:00:00+05:30"
    }
  );
  const cancelled = await applyPaperTradingMutation(
    terminalRepository,
    cancelMutation
  );
  assert(
    cancelled.status === "applied" &&
      cancelled.aggregate.request.status === "cancelled" &&
      cancelled.aggregate.request.cancelledAt ===
        "2026-10-03T10:00:00+05:30",
    "Command planner must support the explicit cancel terminal."
  );

  const expireCreate = planCreatePaperTradingMutation({
    mutationId: "cmd-terminal-create-expire-001",
    request: {
      ...createMutation.nextRequest,
      id: "paper-command-expire-001"
    }
  });
  const expireCreated = await applyPaperTradingMutation(
    terminalRepository,
    expireCreate
  );
  const expireMutation = planExpirePaperTradingMutation(
    expireCreated.aggregate,
    {
      mutationId: "cmd-terminal-expire-001",
      expiredAt: "2026-10-03T15:30:00+05:30"
    }
  );
  const expired = await applyPaperTradingMutation(
    terminalRepository,
    expireMutation
  );
  assert(
    expired.status === "applied" &&
      expired.aggregate.request.status === "expired" &&
      expired.aggregate.request.expiredAt ===
        "2026-10-03T15:30:00+05:30",
    "Command planner must support the exact-cutoff expiry terminal."
  );

  assertTypeError(
    () =>
      planPreparePaperTradingMutation(
        { ...created.aggregate, revision: 0 },
        {
          mutationId: "cmd-invalid-revision",
          preparedAt: "2026-10-03T09:16:00+05:30"
        }
      ),
    /revision must be a positive safe integer/
  );

  assertTypeError(
    () =>
      markPaperTradingAggregate(
        created.aggregate,
        {
          positionId: "missing-position",
          methodologyVersion: "paper-mark-v1",
          marketDataSourceReference: "market-feed:nfo",
          markedAt: "2026-10-03T09:20:00+05:30",
          markPrice: 100
        }
      ),
    /requires an open position before mark/
  );

  const source = readFileSync(
    "src/modules/paper-trading/commands.ts",
    "utf8"
  );
  for (const forbidden of [
    "Date.now",
    "Math.random",
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder("
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper command planner must not activate hidden runtime behavior: ${forbidden}`
    );
  }

  console.log(
    "Paper trading command tests passed: deterministic planning, exact replay idempotency, CAS conflict handling, terminal actions, mark-to-market and close orchestration verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
