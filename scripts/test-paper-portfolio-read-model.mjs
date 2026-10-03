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
  join(tmpdir(), "nivedge-paper-portfolio-")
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
    `Paper portfolio test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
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
    planCancelPaperTradingMutation,
    planExpirePaperTradingMutation,
    planOpenPaperTradingMutation,
    planClosePaperTradingMutation,
    applyPaperTradingMutation
  } = require(
    join(tempDir, "modules", "paper-trading", "commands.js")
  );
  const {
    buildPaperPortfolioReadModel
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

  function requestInput({
    id,
    createdAt,
    expiresAt = "2026-10-03T15:30:00+05:30",
    symbol = "NIFTY26OCT22000CE",
    instrumentId = `NFO:${symbol}`,
    side = "buy",
    quantity = 50,
    limitPrice = 100,
    userId = "user-001"
  }) {
    return {
      id,
      userId,
      opportunityVersionId: `opportunity-${id}`,
      orderDraft: {
        instrument: {
          market: "NFO",
          symbol,
          instrumentId
        },
        side,
        quantity,
        orderType: "limit",
        productType: "intraday",
        validity: "day",
        limitPrice
      },
      createdAt,
      expiresAt
    };
  }

  async function create(id, createdAt, options = {}) {
    const mutation = planCreatePaperTradingMutation({
      mutationId: `create-${id}`,
      request: requestInput({ id, createdAt, ...options })
    });
    const result = await applyPaperTradingMutation(
      repository,
      mutation
    );
    assert(result.status === "applied", `Create failed for ${id}.`);
    return result.aggregate;
  }

  async function prepare(aggregate, preparedAt) {
    const result = await applyPaperTradingMutation(
      repository,
      planPreparePaperTradingMutation(aggregate, {
        mutationId: `prepare-${aggregate.request.id}`,
        preparedAt
      })
    );
    assert(
      result.status === "applied",
      `Prepare failed for ${aggregate.request.id}.`
    );
    return result.aggregate;
  }

  async function open(
    aggregate,
    {
      positionId,
      intendedEntry,
      entryPrice,
      stopLoss,
      target,
      referenceTimestamp,
      fillTimestamp
    }
  ) {
    const result = await applyPaperTradingMutation(
      repository,
      planOpenPaperTradingMutation(aggregate, {
        mutationId: `open-${aggregate.request.id}`,
        positionId,
        plan: {
          opportunityVersionId:
            aggregate.request.opportunityVersionId,
          direction:
            aggregate.request.orderDraft.side === "buy"
              ? "long"
              : "short",
          quantity: aggregate.request.orderDraft.quantity,
          intendedEntry,
          stopLoss,
          target
        },
        entryEvidence: createPaperFillEvidence({
          paperFollowRequestId: aggregate.request.id,
          executionMode: "paper",
          methodologyVersion: "paper-entry-v1",
          marketDataSourceReference:
            "market-feed:nfo:test-session",
          referenceTimestamp,
          simulatedFillTimestamp: fillTimestamp,
          simulatedFillPrice: entryPrice,
          quantity: aggregate.request.orderDraft.quantity,
          assumptions: ["Full-position simulated entry."]
        })
      })
    );
    assert(
      result.status === "applied",
      `Open failed for ${aggregate.request.id}.`
    );
    return result.aggregate;
  }

  async function close(
    aggregate,
    {
      referenceTimestamp,
      fillTimestamp,
      exitPrice,
      exitReason = "manual"
    }
  ) {
    const result = await applyPaperTradingMutation(
      repository,
      planClosePaperTradingMutation(aggregate, {
        mutationId: `close-${aggregate.request.id}`,
        exitReason,
        exitEvidence: createPaperFillEvidence({
          paperFollowRequestId: aggregate.request.id,
          executionMode: "paper",
          methodologyVersion: "paper-exit-v1",
          marketDataSourceReference:
            "market-feed:nfo:test-session",
          referenceTimestamp,
          simulatedFillTimestamp: fillTimestamp,
          simulatedFillPrice: exitPrice,
          quantity: aggregate.request.orderDraft.quantity,
          assumptions: ["Full-position simulated exit."]
        })
      })
    );
    assert(
      result.status === "applied",
      `Close failed for ${aggregate.request.id}.`
    );
    return result.aggregate;
  }

  const draft = await create(
    "paper-draft-001",
    "2026-10-03T09:15:00+05:30"
  );

  const waitingCreated = await create(
    "paper-waiting-001",
    "2026-10-03T09:16:00+05:30"
  );
  const waiting = await prepare(
    waitingCreated,
    "2026-10-03T09:17:00+05:30"
  );

  const cancelCreated = await create(
    "paper-cancelled-001",
    "2026-10-03T09:18:00+05:30"
  );
  const cancelledResult = await applyPaperTradingMutation(
    repository,
    planCancelPaperTradingMutation(cancelCreated, {
      mutationId: "cancel-paper-cancelled-001",
      cancelledAt: "2026-10-03T10:05:00+05:30"
    })
  );
  assert(
    cancelledResult.status === "applied",
    "Cancelled fixture failed."
  );
  const cancelled = cancelledResult.aggregate;

  const expireCreated = await create(
    "paper-expired-001",
    "2026-10-03T09:19:00+05:30",
    { expiresAt: "2026-10-03T10:00:00+05:30" }
  );
  const expiredResult = await applyPaperTradingMutation(
    repository,
    planExpirePaperTradingMutation(expireCreated, {
      mutationId: "expire-paper-expired-001",
      expiredAt: "2026-10-03T10:00:00+05:30"
    })
  );
  assert(
    expiredResult.status === "applied",
    "Expired fixture failed."
  );
  const expired = expiredResult.aggregate;

  const activeFreshPrepared = await prepare(
    await create(
      "paper-active-fresh-001",
      "2026-10-03T09:20:00+05:30"
    ),
    "2026-10-03T09:21:00+05:30"
  );
  const activeFresh = await open(activeFreshPrepared, {
    positionId: "position-fresh-001",
    intendedEntry: 100,
    entryPrice: 101,
    stopLoss: 95,
    target: 110,
    referenceTimestamp: "2026-10-03T09:21:59+05:30",
    fillTimestamp: "2026-10-03T09:22:00+05:30"
  });

  const activeStalePrepared = await prepare(
    await create(
      "paper-active-stale-001",
      "2026-10-03T09:23:00+05:30",
      { limitPrice: 200 }
    ),
    "2026-10-03T09:24:00+05:30"
  );
  const activeStale = await open(activeStalePrepared, {
    positionId: "position-stale-001",
    intendedEntry: 200,
    entryPrice: 201,
    stopLoss: 190,
    target: 220,
    referenceTimestamp: "2026-10-03T09:24:59+05:30",
    fillTimestamp: "2026-10-03T09:25:00+05:30"
  });

  const completedPrepared = await prepare(
    await create(
      "paper-closed-001",
      "2026-10-03T09:26:00+05:30"
    ),
    "2026-10-03T09:27:00+05:30"
  );
  const completedOpen = await open(completedPrepared, {
    positionId: "position-closed-001",
    intendedEntry: 100,
    entryPrice: 101,
    stopLoss: 95,
    target: 110,
    referenceTimestamp: "2026-10-03T09:27:59+05:30",
    fillTimestamp: "2026-10-03T09:28:00+05:30"
  });
  const completed = await close(completedOpen, {
    referenceTimestamp: "2026-10-03T09:29:59+05:30",
    fillTimestamp: "2026-10-03T09:30:00+05:30",
    exitPrice: 109
  });

  const aggregates = [
    draft,
    waiting,
    cancelled,
    expired,
    activeFresh,
    activeStale,
    completed
  ];

  const freshMark = {
    positionId: "position-fresh-001",
    methodologyVersion: "paper-mark-v1",
    marketDataSourceReference:
      "market-feed:nfo:test-session",
    markedAt: "2026-10-03T10:59:00+05:30",
    markPrice: 104
  };

  const staleMark = {
    positionId: "position-stale-001",
    methodologyVersion: "paper-mark-v1",
    marketDataSourceReference:
      "market-feed:nfo:test-session",
    markedAt: "2026-10-03T10:50:00+05:30",
    markPrice: 198
  };

  const partial = buildPaperPortfolioReadModel({
    userId: "user-001",
    aggregates,
    marks: [freshMark, staleMark],
    asOf: "2026-10-03T11:00:00+05:30",
    maxMarkAgeSeconds: 300
  });

  assert(
    partial.summary.openTrades === 2 &&
      partial.summary.closedTrades === 1 &&
      partial.summary.pendingRequests === 2 &&
      partial.summary.cancelledRequests === 1 &&
      partial.summary.expiredRequests === 1,
    "Portfolio lifecycle counts are incorrect."
  );
  assert(
    partial.summary.freshOpenTrades === 1 &&
      partial.summary.staleOpenTrades === 1 &&
      partial.summary.missingMarkOpenTrades === 0,
    "Fresh/stale open-trade counts are incorrect."
  );
  assert(
    partial.summary.realizedPnl === 400,
    "Validated closed trade must contribute realized P&L."
  );
  assert(
    partial.summary.unrealizedPnl === null &&
      partial.summary.totalPnl === null,
    "Any stale open mark must make portfolio unrealized/total P&L unavailable."
  );

  const freshRow = partial.openTrades.find(
    (trade) => trade.positionId === "position-fresh-001"
  );
  assert(
    freshRow?.markStatus === "fresh" &&
      freshRow.unrealizedPnl === 150 &&
      freshRow.exitTrigger === "none",
    "Fresh open trade must expose domain-derived unrealized P&L."
  );

  const staleRow = partial.openTrades.find(
    (trade) => trade.positionId === "position-stale-001"
  );
  assert(
    staleRow?.markStatus === "stale" &&
      staleRow.markPrice === 198 &&
      staleRow.unrealizedPnl === null &&
      staleRow.exitTrigger === null,
    "Stale trade may expose its stale mark but must not expose current unrealized P&L."
  );

  const fullyMarked = buildPaperPortfolioReadModel({
    userId: "user-001",
    aggregates,
    marks: [
      freshMark,
      {
        ...staleMark,
        markedAt: "2026-10-03T10:58:00+05:30"
      }
    ],
    asOf: "2026-10-03T11:00:00+05:30",
    maxMarkAgeSeconds: 300
  });
  assert(
    fullyMarked.summary.freshOpenTrades === 2 &&
      fullyMarked.summary.unrealizedPnl === 0 &&
      fullyMarked.summary.totalPnl === 400,
    "Portfolio totals must include unrealized P&L only when every open trade has a fresh mark."
  );

  const exactCutoff = buildPaperPortfolioReadModel({
    userId: "user-001",
    aggregates: [activeFresh],
    marks: [
      {
        ...freshMark,
        markedAt: "2026-10-03T10:55:00+05:30"
      }
    ],
    asOf: "2026-10-03T11:00:00+05:30",
    maxMarkAgeSeconds: 300
  });
  assert(
    exactCutoff.summary.freshOpenTrades === 1 &&
      exactCutoff.summary.staleOpenTrades === 0,
    "A mark exactly at the freshness cutoff must remain fresh."
  );

  const missingMark = buildPaperPortfolioReadModel({
    userId: "user-001",
    aggregates: [activeFresh, activeStale],
    marks: [freshMark],
    asOf: "2026-10-03T11:00:00+05:30",
    maxMarkAgeSeconds: 300
  });
  assert(
    missingMark.summary.missingMarkOpenTrades === 1 &&
      missingMark.summary.unrealizedPnl === null &&
      missingMark.summary.totalPnl === null,
    "Missing open-position marks must fail portfolio P&L closed."
  );

  const closedOnly = buildPaperPortfolioReadModel({
    userId: "user-001",
    aggregates: [completed],
    marks: [],
    asOf: "2026-10-03T11:00:00+05:30",
    maxMarkAgeSeconds: 300
  });
  assert(
    closedOnly.summary.openTrades === 0 &&
      closedOnly.summary.unrealizedPnl === 0 &&
      closedOnly.summary.realizedPnl === 400 &&
      closedOnly.summary.totalPnl === 400,
    "A portfolio with no open positions should have zero unrealized P&L."
  );

  assertTypeError(
    () =>
      buildPaperPortfolioReadModel({
        userId: "user-001",
        aggregates: [activeFresh],
        marks: [freshMark, { ...freshMark }],
        asOf: "2026-10-03T11:00:00+05:30",
        maxMarkAgeSeconds: 300
      }),
    /Duplicate paper mark/
  );

  assertTypeError(
    () =>
      buildPaperPortfolioReadModel({
        userId: "user-001",
        aggregates: [activeFresh],
        marks: [
          {
            ...freshMark,
            positionId: "unknown-position"
          }
        ],
        asOf: "2026-10-03T11:00:00+05:30",
        maxMarkAgeSeconds: 300
      }),
    /does not match an active paper position/
  );

  assertTypeError(
    () =>
      buildPaperPortfolioReadModel({
        userId: "user-001",
        aggregates: [activeFresh],
        marks: [
          {
            ...freshMark,
            markedAt: "2026-10-03T11:00:01+05:30"
          }
        ],
        asOf: "2026-10-03T11:00:00+05:30",
        maxMarkAgeSeconds: 300
      }),
    /later than the portfolio asOf/
  );

  assertTypeError(
    () =>
      buildPaperPortfolioReadModel({
        userId: "user-001",
        aggregates: [activeFresh],
        marks: [
          {
            ...freshMark,
            markedAt: "2026-10-03T09:21:00+05:30"
          }
        ],
        asOf: "2026-10-03T11:00:00+05:30",
        maxMarkAgeSeconds: 300
      }),
    /cannot be earlier than position.openedAt/
  );

  const foreignRepository =
    new InMemoryPaperTradingRepository();
  const foreignCreate = planCreatePaperTradingMutation({
    mutationId: "create-foreign-001",
    request: requestInput({
      id: "paper-foreign-001",
      userId: "user-002",
      createdAt: "2026-10-03T09:40:00+05:30"
    })
  });
  const foreignResult = await applyPaperTradingMutation(
    foreignRepository,
    foreignCreate
  );
  assert(
    foreignResult.status === "applied",
    "Foreign-user fixture failed."
  );

  assertTypeError(
    () =>
      buildPaperPortfolioReadModel({
        userId: "user-001",
        aggregates: [foreignResult.aggregate],
        marks: [],
        asOf: "2026-10-03T11:00:00+05:30",
        maxMarkAgeSeconds: 300
      }),
    /aggregate userId must match/
  );

  assertTypeError(
    () =>
      buildPaperPortfolioReadModel({
        userId: "user-001",
        aggregates: [draft, draft],
        marks: [],
        asOf: "2026-10-03T11:00:00+05:30",
        maxMarkAgeSeconds: 300
      }),
    /Duplicate paper aggregate/
  );

  assertTypeError(
    () =>
      buildPaperPortfolioReadModel({
        userId: "user-001",
        aggregates: [draft],
        marks: [],
        asOf: "2026-10-03T09:14:59+05:30",
        maxMarkAgeSeconds: 300
      }),
    /request.createdAt cannot be later/
  );

  assertTypeError(
    () =>
      buildPaperPortfolioReadModel({
        userId: "user-001",
        aggregates: [draft],
        marks: [],
        asOf: "2026-10-03T11:00:00+05:30",
        maxMarkAgeSeconds: Number.MAX_SAFE_INTEGER
      }),
    /converted to milliseconds safely/
  );

  const source = readFileSync(
    "src/modules/paper-trading/portfolio-read-model.ts",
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
      `Paper portfolio read model must not activate hidden behavior: ${forbidden}`
    );
  }

  console.log(
    "Paper portfolio read-model tests passed: lifecycle counts, realized P&L, fresh/stale/missing marks, fail-closed totals, ownership, chronology and duplicate guards verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
