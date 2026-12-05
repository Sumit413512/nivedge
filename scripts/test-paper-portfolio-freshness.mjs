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
  join(tmpdir(), "nivedge-paper-portfolio-freshness-")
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
    `Paper portfolio freshness test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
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
    planOpenPaperTradingMutation,
    planClosePaperTradingMutation,
    applyPaperTradingMutation
  } = require(
    join(tempDir, "modules", "paper-trading", "commands.js")
  );
  const {
    readPaperPortfolioFromMarketProvider,
    projectPaperPortfolioFromMarketProvider,
    maxConcurrentPaperPortfolioQuoteReads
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
    symbol,
    createdAt,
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
          instrumentId: `NFO:${symbol}`,
          optionContract: {
            kind: "option",
            underlying: "NIFTY",
            expiry: "2026-10-29",
            strike: 22000,
            optionSide: "call"
          }
        },
        side: "buy",
        quantity,
        orderType: "limit",
        productType: "intraday",
        validity: "day",
        limitPrice
      },
      createdAt,
      expiresAt: "2026-10-03T15:30:00+05:30"
    };
  }

  async function create(request) {
    const result = await applyPaperTradingMutation(
      repository,
      planCreatePaperTradingMutation({
        mutationId: `create-${request.id}`,
        request
      })
    );
    assert(result.status === "applied", `Create failed for ${request.id}.`);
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
    assert(result.status === "applied", "Prepare failed.");
    return result.aggregate;
  }

  async function open(
    aggregate,
    { positionId, intendedEntry, entryPrice, stopLoss, target, fillTimestamp }
  ) {
    const result = await applyPaperTradingMutation(
      repository,
      planOpenPaperTradingMutation(aggregate, {
        mutationId: `open-${aggregate.request.id}`,
        positionId,
        plan: {
          opportunityVersionId:
            aggregate.request.opportunityVersionId,
          direction: "long",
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
            `fixture:${aggregate.request.orderDraft.instrument.symbol}`,
          referenceTimestamp: fillTimestamp,
          simulatedFillTimestamp: fillTimestamp,
          simulatedFillPrice: entryPrice,
          quantity: aggregate.request.orderDraft.quantity,
          assumptions: ["Fixture paper fill."]
        })
      })
    );
    assert(result.status === "applied", "Open failed.");
    return result.aggregate;
  }

  async function close(aggregate, exitPrice, closedAt) {
    const result = await applyPaperTradingMutation(
      repository,
      planClosePaperTradingMutation(aggregate, {
        mutationId: `close-${aggregate.request.id}`,
        exitReason: "manual",
        exitEvidence: createPaperFillEvidence({
          paperFollowRequestId: aggregate.request.id,
          executionMode: "paper",
          methodologyVersion: "paper-exit-v1",
          marketDataSourceReference:
            `fixture:${aggregate.request.orderDraft.instrument.symbol}`,
          referenceTimestamp: closedAt,
          simulatedFillTimestamp: closedAt,
          simulatedFillPrice: exitPrice,
          quantity: aggregate.request.orderDraft.quantity,
          assumptions: ["Fixture paper exit."]
        })
      })
    );
    assert(result.status === "applied", "Close failed.");
    return result.aggregate;
  }

  await create(
    requestInput({
      id: "portfolio-draft-001",
      symbol: "NIFTY-DRAFT",
      createdAt: "2026-10-03T09:15:00+05:30"
    })
  );

  const fresh = await open(
    await prepare(
      await create(
        requestInput({
          id: "portfolio-fresh-001",
          symbol: "NIFTY-FRESH",
          createdAt: "2026-10-03T09:16:00+05:30"
        })
      ),
      "2026-10-03T09:17:00+05:30"
    ),
    {
      positionId: "position-fresh-001",
      intendedEntry: 100,
      entryPrice: 101,
      stopLoss: 95,
      target: 110,
      fillTimestamp: "2026-10-03T09:18:00+05:30"
    }
  );

  const stale = await open(
    await prepare(
      await create(
        requestInput({
          id: "portfolio-stale-001",
          symbol: "NIFTY-STALE",
          createdAt: "2026-10-03T09:19:00+05:30",
          limitPrice: 200
        })
      ),
      "2026-10-03T09:20:00+05:30"
    ),
    {
      positionId: "position-stale-001",
      intendedEntry: 200,
      entryPrice: 201,
      stopLoss: 190,
      target: 220,
      fillTimestamp: "2026-10-03T09:21:00+05:30"
    }
  );

  const unavailable = await open(
    await prepare(
      await create(
        requestInput({
          id: "portfolio-unavailable-001",
          symbol: "NIFTY-UNAVAILABLE",
          createdAt: "2026-10-03T09:22:00+05:30",
          limitPrice: 50
        })
      ),
      "2026-10-03T09:23:00+05:30"
    ),
    {
      positionId: "position-unavailable-001",
      intendedEntry: 50,
      entryPrice: 51,
      stopLoss: 45,
      target: 60,
      fillTimestamp: "2026-10-03T09:24:00+05:30"
    }
  );

  const completedOpen = await open(
    await prepare(
      await create(
        requestInput({
          id: "portfolio-closed-001",
          symbol: "NIFTY-CLOSED",
          createdAt: "2026-10-03T09:25:00+05:30"
        })
      ),
      "2026-10-03T09:26:00+05:30"
    ),
    {
      positionId: "position-closed-001",
      intendedEntry: 100,
      entryPrice: 101,
      stopLoss: 95,
      target: 110,
      fillTimestamp: "2026-10-03T09:27:00+05:30"
    }
  );
  await close(
    completedOpen,
    109,
    "2026-10-03T09:30:00+05:30"
  );

  const policy = {
    methodologyVersion: "paper-portfolio-last-price-v1",
    freshnessPolicy: {
      policyReference: "portfolio-quote-freshness-v1",
      maxAgeMs: 300_000,
      maxFutureSkewMs: 1_000
    }
  };

  let providerReads = 0;
  const mixedProvider = {
    async readQuote(instrument) {
      providerReads += 1;

      if (instrument.symbol === "NIFTY-FRESH") {
        return {
          instrument,
          sourceReference: "provider-a:fresh",
          observedAt: "2026-10-03T10:59:00+05:30",
          receivedAt: "2026-10-03T10:59:00.100+05:30",
          lastPrice: 104,
          bid: 103.9,
          ask: 104.1
        };
      }
      if (instrument.symbol === "NIFTY-STALE") {
        return {
          instrument,
          sourceReference: "provider-a:stale",
          observedAt: "2026-10-03T10:50:00+05:30",
          receivedAt: "2026-10-03T10:50:00.100+05:30",
          lastPrice: 198,
          bid: 197.9,
          ask: 198.1
        };
      }
      if (instrument.symbol === "NIFTY-UNAVAILABLE") {
        return null;
      }

      throw new Error(
        `Provider should not be called for ${instrument.symbol}.`
      );
    }
  };

  const mixed = await readPaperPortfolioFromMarketProvider(
    repository,
    mixedProvider,
    "user-001",
    "2026-10-03T11:00:00+05:30",
    policy
  );

  assert(
    providerReads === 3,
    "Portfolio must perform exactly one quote read per open position and none for draft/closed items."
  );
  assert(
    mixed.openTrades.every((trade) =>
      trade.optionContract?.underlying === "NIFTY" &&
      trade.optionContract?.expiry === "2026-10-29" &&
      trade.optionContract?.strike === 22000 &&
      trade.optionContract?.optionSide === "call"
    ) &&
    mixed.closedTrades.every((trade) => trade.optionContract?.expiry === "2026-10-29") &&
    mixed.pendingRequests.every((trade) => trade.optionContract?.expiry === "2026-10-29"),
    "Portfolio projections must retain stored option contract identity for every lifecycle state."
  );
  assert(
    mixed.summary.openTrades === 3 &&
      mixed.summary.closedTrades === 1 &&
      mixed.summary.pendingRequests === 1,
    "Portfolio lifecycle counts are incorrect."
  );
  assert(
    mixed.summary.freshOpenTrades === 1 &&
      mixed.summary.staleOpenTrades === 1 &&
      mixed.summary.futureOpenTrades === 0 &&
      mixed.summary.unavailableOpenTrades === 1,
    "Portfolio market-data status counts are incorrect."
  );
  assert(
    mixed.summary.realizedPnl === 400 &&
      mixed.summary.grossRealizedPnl === 400 &&
      mixed.summary.realizedSimulatedCharges === 0 &&
      mixed.summary.netRealizedPnl === 400,
    "Legacy closed paper trade must preserve gross P&L and have zero simulated charges."
  );
  assert(
    mixed.summary.unrealizedPnl === null &&
      mixed.summary.grossUnrealizedPnl === null &&
      mixed.summary.netUnrealizedPnlToDate === null &&
      mixed.summary.totalPnl === null &&
      mixed.summary.grossTotalPnl === null &&
      mixed.summary.netTotalPnlToDate === null &&
      mixed.summary.openEntrySimulatedCharges === 0 &&
      mixed.summary.simulatedChargesToDate === 0,
    "Any stale/unavailable open position must make gross/net current P&L unavailable while known legacy charges remain zero."
  );

  const freshRow = mixed.openTrades.find(
    (row) => row.positionId === "position-fresh-001"
  );
  assert(
    freshRow?.mark.status === "fresh" &&
      freshRow.mark.markPrice === 104 &&
      freshRow.mark.unrealizedPnl === 150 &&
      freshRow.mark.grossUnrealizedPnl === 150 &&
      freshRow.mark.entrySimulatedCharges === 0 &&
      freshRow.mark.netPnlToDate === 150 &&
      freshRow.mark.exitTrigger === "none",
    "Legacy fresh open position must expose gross P&L with zero-charge net equivalence."
  );

  const staleRow = mixed.openTrades.find(
    (row) => row.positionId === "position-stale-001"
  );
  assert(
    staleRow?.mark.status === "market_data_stale" &&
      !("unrealizedPnl" in staleRow.mark),
    "Stale quote must not expose current unrealized P&L."
  );

  const unavailableRow = mixed.openTrades.find(
    (row) => row.positionId === "position-unavailable-001"
  );
  assert(
    unavailableRow?.mark.status === "market_data_unavailable",
    "Unavailable quote must remain explicit."
  );

  let allFreshReads = 0;
  const allFresh = await readPaperPortfolioFromMarketProvider(
    repository,
    {
      async readQuote(instrument) {
        allFreshReads += 1;
        const prices = {
          "NIFTY-FRESH": 104,
          "NIFTY-STALE": 198,
          "NIFTY-UNAVAILABLE": 52
        };
        const lastPrice = prices[instrument.symbol];
        if (lastPrice === undefined) {
          throw new Error("Unexpected quote request.");
        }
        return {
          instrument,
          sourceReference: `provider-a:${instrument.symbol}`,
          observedAt: "2026-10-03T10:59:00+05:30",
          receivedAt: "2026-10-03T10:59:00.100+05:30",
          lastPrice,
          bid: lastPrice - 0.1,
          ask: lastPrice + 0.1
        };
      }
    },
    "user-001",
    "2026-10-03T11:00:00+05:30",
    policy
  );

  assert(allFreshReads === 3, "All-fresh read should still read each open position once.");
  assert(
    allFresh.summary.freshOpenTrades === 3 &&
      allFresh.summary.unrealizedPnl === 50 &&
      allFresh.summary.grossUnrealizedPnl === 50 &&
      allFresh.summary.netUnrealizedPnlToDate === 50 &&
      allFresh.summary.totalPnl === 450 &&
      allFresh.summary.grossTotalPnl === 450 &&
      allFresh.summary.netTotalPnlToDate === 450 &&
      allFresh.summary.simulatedChargesToDate === 0,
    "Legacy portfolio totals must aggregate gross/net equally when every open position has a fresh mark and no friction charges exist."
  );

  const concurrentAggregates = [];
  for (let index = 0; index < 9; index += 1) {
    const minute = 10 + index * 3;
    const createdAt = `2026-10-03T10:${String(minute).padStart(2, "0")}:00+05:30`;
    const preparedAt = `2026-10-03T10:${String(minute + 1).padStart(2, "0")}:00+05:30`;
    const fillTimestamp = `2026-10-03T10:${String(minute + 2).padStart(2, "0")}:00+05:30`;
    const requestId = `portfolio-concurrent-${String(index + 1).padStart(3, "0")}`;
    concurrentAggregates.push(
      await open(
        await prepare(
          await create(
            requestInput({
              id: requestId,
              symbol: `NIFTY-CONCURRENT-${index + 1}`,
              createdAt
            })
          ),
          preparedAt
        ),
        {
          positionId: `position-concurrent-${String(index + 1).padStart(3, "0")}`,
          intendedEntry: 100,
          entryPrice: 101,
          stopLoss: 95,
          target: 110,
          fillTimestamp
        }
      )
    );
  }

  let concurrentReads = 0;
  let activeReads = 0;
  let maxActiveReads = 0;
  let releaseFirstWave;
  const firstWaveGate = new Promise((resolve) => {
    releaseFirstWave = resolve;
  });

  const concurrentPortfolio = await projectPaperPortfolioFromMarketProvider(
    concurrentAggregates,
    {
      async readQuote(instrument) {
        concurrentReads += 1;
        activeReads += 1;
        maxActiveReads = Math.max(maxActiveReads, activeReads);

        if (concurrentReads === maxConcurrentPaperPortfolioQuoteReads) {
          releaseFirstWave();
        }
        await firstWaveGate;

        activeReads -= 1;
        return {
          instrument,
          sourceReference: `provider-concurrent:${instrument.symbol}`,
          observedAt: "2026-10-03T10:59:00+05:30",
          receivedAt: "2026-10-03T10:59:00.100+05:30",
          lastPrice: 104,
          bid: 103.9,
          ask: 104.1
        };
      }
    },
    "user-001",
    "2026-10-03T11:00:00+05:30",
    policy
  );

  assert(
    maxConcurrentPaperPortfolioQuoteReads === 4 &&
      concurrentReads === 9 &&
      maxActiveReads === 4 &&
      activeReads === 0,
    "Paper portfolio quote reads must use exactly one read per open position with a hard four-read concurrency ceiling."
  );
  assert(
    concurrentPortfolio.summary.openTrades === 9 &&
      concurrentPortfolio.summary.freshOpenTrades === 9 &&
      concurrentPortfolio.summary.unavailableOpenTrades === 0 &&
      concurrentPortfolio.openTrades[0].requestId ===
        "portfolio-concurrent-009" &&
      concurrentPortfolio.openTrades[8].requestId ===
        "portfolio-concurrent-001",
    "Bounded concurrency must preserve deterministic newest-first portfolio ordering and freshness counts."
  );

  let invalidSnapshotReads = 0;
  await assertTypeError(
    () =>
      projectPaperPortfolioFromMarketProvider(
        [
          concurrentAggregates[0],
          {
            ...concurrentAggregates[1],
            request: {
              ...concurrentAggregates[1].request,
              userId: "user-002"
            }
          }
        ],
        {
          async readQuote() {
            invalidSnapshotReads += 1;
            throw new Error(
              "Provider must not be called before the complete aggregate snapshot validates."
            );
          }
        },
        "user-001",
        "2026-10-03T11:00:00+05:30",
        policy
      ),
    /aggregate userId must match/
  );
  assert(
    invalidSnapshotReads === 0,
    "Paper portfolio must validate the complete storage snapshot before starting concurrent provider reads."
  );

  let closedOnlyReads = 0;
  const closedOnly = await readPaperPortfolioFromMarketProvider(
    {
      ...repository,
      async listForUser() {
        return [
          (await repository.findByRequestId(
            "user-001",
            "portfolio-closed-001"
          ))
        ].filter(Boolean);
      }
    },
    {
      async readQuote() {
        closedOnlyReads += 1;
        throw new Error("Closed positions must not read market data.");
      }
    },
    "user-001",
    "2026-10-03T11:00:00+05:30",
    policy
  );
  assert(
    closedOnlyReads === 0 &&
      closedOnly.summary.openTrades === 0 &&
      closedOnly.summary.unrealizedPnl === 0 &&
      closedOnly.summary.grossUnrealizedPnl === 0 &&
      closedOnly.summary.netUnrealizedPnlToDate === 0 &&
      closedOnly.summary.totalPnl === 400 &&
      closedOnly.summary.grossTotalPnl === 400 &&
      closedOnly.summary.netTotalPnlToDate === 400 &&
      closedOnly.summary.simulatedChargesToDate === 0,
    "Legacy closed-only portfolio must not read market data and must preserve gross/net equivalence."
  );

  const futureOnly = await readPaperPortfolioFromMarketProvider(
    {
      ...repository,
      async listForUser() {
        return [fresh];
      }
    },
    {
      async readQuote(instrument) {
        return {
          instrument,
          sourceReference: "provider-a:future",
          observedAt: "2026-10-03T11:00:02+05:30",
          receivedAt: "2026-10-03T11:00:02+05:30",
          lastPrice: 104,
          bid: 103.9,
          ask: 104.1
        };
      }
    },
    "user-001",
    "2026-10-03T11:00:00+05:30",
    policy
  );
  assert(
    futureOnly.summary.futureOpenTrades === 1 &&
      futureOnly.summary.unrealizedPnl === null &&
      futureOnly.summary.grossUnrealizedPnl === null &&
      futureOnly.summary.netUnrealizedPnlToDate === null &&
      futureOnly.summary.netTotalPnlToDate === null,
    "Future-dated quote must not generate gross or net current paper P&L."
  );

  const providerFailure = new Error("provider transport failed");
  let propagated = null;
  try {
    await readPaperPortfolioFromMarketProvider(
      {
        ...repository,
        async listForUser() {
          return [fresh];
        }
      },
      {
        async readQuote() {
          throw providerFailure;
        }
      },
      "user-001",
      "2026-10-03T11:00:00+05:30",
      policy
    );
  } catch (error) {
    propagated = error;
  }
  assert(
    propagated === providerFailure,
    "Provider exceptions must propagate unchanged."
  );

  await assertTypeError(
    () =>
      readPaperPortfolioFromMarketProvider(
        {
          ...repository,
          async listForUser() {
            return [
              {
                ...fresh,
                request: {
                  ...fresh.request,
                  userId: "user-002"
                }
              }
            ];
          }
        },
        mixedProvider,
        "user-001",
        "2026-10-03T11:00:00+05:30",
        policy
      ),
    /aggregate userId must match/
  );

  const source = readFileSync(
    "src/modules/paper-trading/portfolio-read-model.ts",
    "utf8"
  );
  for (const forbidden of [
    "compareAndSet(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "setTimeout(",
    "setInterval(",
    "Date.now",
    "Math.random"
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper portfolio read model must remain read-only and explicit: ${forbidden}`
    );
  }

  console.log(
    "Paper portfolio freshness tests passed: durable option-contract lifecycle projection, owner-scoped lifecycle projection, fresh/stale/future/unavailable marks, fail-closed portfolio P&L, bounded four-read quote concurrency, full-snapshot pre-I/O validation, deterministic ordering, closed-position no-read behavior and provider-error transparency verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
