import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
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
  join(tmpdir(), "nivedge-paper-repository-")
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
    `Paper repository test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    cancelPaperFollowRequest,
    expirePaperFollowRequest,
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    createPaperTradePlan,
    openPaperPosition,
    closePaperPosition
  } = require(join(tempDir, "domain", "paper-trading.js"));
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

  const repository = new InMemoryPaperTradingRepository();

  const baseRequest = createPaperFollowRequest({
    id: "paper-follow-repo-001",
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
  });

  const createMutation = {
    mutationId: "mutation-create-001",
    userId: baseRequest.userId,
    requestId: baseRequest.id,
    expectedRevision: null,
    nextRequest: baseRequest,
    nextPosition: null
  };

  const created = await repository.compareAndSet(createMutation);
  assert(created.status === "applied", "Initial aggregate create must apply.");

  const createReceipt = await repository.findMutationReceipt(
    baseRequest.userId,
    createMutation.mutationId
  );
  assert(
    createReceipt !== null &&
      createReceipt.requestId === baseRequest.id &&
      createReceipt.aggregate.revision === 1 &&
      typeof createReceipt.operationFingerprint === "string" &&
      createReceipt.operationFingerprint.length > 0,
    "Applied mutation must expose an owner-scoped replay receipt."
  );
  assert(
    (await repository.findMutationReceipt(
      "user-002",
      createMutation.mutationId
    )) === null,
    "Mutation receipts must not leak across users."
  );

  createReceipt.aggregate.request.status = "completed";
  const receiptAgain = await repository.findMutationReceipt(
    baseRequest.userId,
    createMutation.mutationId
  );
  assert(
    receiptAgain?.aggregate.request.status === "draft",
    "Mutation receipt reads must return defensive clones."
  );
  assert(
    created.aggregate.revision === 1,
    "Initial aggregate revision must be 1."
  );
  assert(
    created.aggregate.request.status === "draft" &&
      created.aggregate.position === null,
    "Initial aggregate must contain only the draft request."
  );

  const replay = await repository.compareAndSet(createMutation);
  assert(
    replay.status === "already_applied" &&
      replay.aggregate.revision === 1,
    "Exact mutation replay must be idempotent."
  );

  await assertTypeError(
    () =>
      repository.compareAndSet({
        ...createMutation,
        nextRequest: {
          ...baseRequest,
          expiresAt: "2026-10-03T15:29:00+05:30"
        }
      }),
    /mutationId was already applied with different/
  );

  const found = await repository.findByRequestId(
    "user-001",
    baseRequest.id
  );
  assert(found?.revision === 1, "Owner read should return the aggregate.");
  assert(
    (await repository.findByRequestId("user-002", baseRequest.id)) ===
      null,
    "Cross-user reads must not expose a paper aggregate."
  );
  assert(
    (await repository.listForUser("user-002")).length === 0,
    "Cross-user list must remain empty."
  );

  found.request.status = "completed";
  const refetched = await repository.findByRequestId(
    "user-001",
    baseRequest.id
  );
  assert(
    refetched?.request.status === "draft",
    "Repository reads must be defensive clones."
  );

  const awaiting = preparePaperFollowForMarketData(
    baseRequest,
    "2026-10-03T09:16:00+05:30"
  );
  const prepared = await repository.compareAndSet({
    mutationId: "mutation-prepare-001",
    userId: baseRequest.userId,
    requestId: baseRequest.id,
    expectedRevision: 1,
    nextRequest: awaiting,
    nextPosition: null
  });
  assert(
    prepared.status === "applied" &&
      prepared.aggregate.revision === 2 &&
      prepared.aggregate.request.status === "awaiting_market_data",
    "Preparing for market data must atomically advance revision 1 -> 2."
  );

  const plan = createPaperTradePlan({
    opportunityVersionId: awaiting.opportunityVersionId,
    direction: "long",
    quantity: 50,
    intendedEntry: 100,
    stopLoss: 95,
    target: 110
  });

  const entryEvidence = createPaperFillEvidence({
    paperFollowRequestId: awaiting.id,
    executionMode: "paper",
    methodologyVersion: "paper-fill-v1",
    marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
    referenceTimestamp: "2026-10-03T09:16:00+05:30",
    simulatedFillTimestamp: "2026-10-03T09:16:01+05:30",
    simulatedFillPrice: 101,
    quantity: 50,
    assumptions: ["Full-position paper fill."]
  });

  const opened = openPaperPosition({
    id: "paper-position-repo-001",
    request: awaiting,
    plan,
    entryEvidence
  });

  const exitEvidence = createPaperFillEvidence({
    paperFollowRequestId: opened.request.id,
    executionMode: "paper",
    methodologyVersion: "paper-exit-v1",
    marketDataSourceReference: "market-feed:nfo:nifty:2026-10-03",
    referenceTimestamp: "2026-10-03T09:29:59+05:30",
    simulatedFillTimestamp: "2026-10-03T09:30:00+05:30",
    simulatedFillPrice: 109,
    quantity: 50,
    assumptions: ["Full-position paper exit."]
  });

  const closed = closePaperPosition({
    request: opened.request,
    position: opened.position,
    exitEvidence,
    exitReason: "manual"
  });

  await assertTypeError(
    () =>
      repository.compareAndSet({
        mutationId: "mutation-skip-active-001",
        userId: baseRequest.userId,
        requestId: baseRequest.id,
        expectedRevision: 2,
        nextRequest: closed.request,
        nextPosition: closed.position
      }),
    /Unsupported paper trading transition/
  );

  const activated = await repository.compareAndSet({
    mutationId: "mutation-open-001",
    userId: baseRequest.userId,
    requestId: baseRequest.id,
    expectedRevision: 2,
    nextRequest: opened.request,
    nextPosition: opened.position
  });
  assert(
    activated.status === "applied" &&
      activated.aggregate.revision === 3 &&
      activated.aggregate.request.status === "active" &&
      activated.aggregate.position?.status === "open",
    "Open request and position must commit atomically at revision 3."
  );

  await assertTypeError(
    () =>
      repository.compareAndSet({
        mutationId: "mutation-illegal-active-expiry-001",
        userId: baseRequest.userId,
        requestId: baseRequest.id,
        expectedRevision: 3,
        nextRequest: expirePaperFollowRequest(
          awaiting,
          "2026-10-03T15:30:00+05:30"
        ),
        nextPosition: null
      }),
    /Unsupported paper trading transition/
  );

  const stale = await repository.compareAndSet({
    mutationId: "mutation-stale-close-001",
    userId: baseRequest.userId,
    requestId: baseRequest.id,
    expectedRevision: 2,
    nextRequest: closed.request,
    nextPosition: closed.position
  });
  assert(
    stale.status === "conflict" && stale.currentRevision === 3,
    "Stale compare-and-set must return the current revision without writing."
  );

  const closedResult = await repository.compareAndSet({
    mutationId: "mutation-close-001",
    userId: baseRequest.userId,
    requestId: baseRequest.id,
    expectedRevision: 3,
    nextRequest: closed.request,
    nextPosition: closed.position
  });
  assert(
    closedResult.status === "applied" &&
      closedResult.aggregate.revision === 4 &&
      closedResult.aggregate.request.status === "completed" &&
      closedResult.aggregate.position?.status === "closed",
    "Close request and position must commit atomically at revision 4."
  );
  assert(
    closedResult.aggregate.position?.realizedPnl === 400,
    "Repository must retain domain-derived realized P&L."
  );

  await assertTypeError(
    () =>
      repository.compareAndSet({
        mutationId: "mutation-tampered-pnl-001",
        userId: baseRequest.userId,
        requestId: baseRequest.id,
        expectedRevision: 4,
        nextRequest: closed.request,
        nextPosition: {
          ...closed.position,
          realizedPnl: 999999
        }
      }),
    /realizedPnl does not match/
  );

  const foreignRequest = createPaperFollowRequest({
    ...baseRequest,
    userId: "user-002"
  });
  const foreignConflict = await repository.compareAndSet({
    mutationId: "mutation-foreign-001",
    userId: "user-002",
    requestId: baseRequest.id,
    expectedRevision: 4,
    nextRequest: foreignRequest,
    nextPosition: null
  });
  assert(
    foreignConflict.status === "conflict" &&
      foreignConflict.currentRevision === null,
    "Cross-user mutation conflicts must not reveal another user's revision."
  );

  const secondRequest = createPaperFollowRequest({
    ...baseRequest,
    id: "paper-follow-repo-002",
    createdAt: "2026-10-03T09:20:00+05:30"
  });
  const secondCreate = await repository.compareAndSet({
    mutationId: "mutation-create-002",
    userId: secondRequest.userId,
    requestId: secondRequest.id,
    expectedRevision: null,
    nextRequest: secondRequest,
    nextPosition: null
  });
  assert(secondCreate.status === "applied", "Second aggregate create failed.");

  const list = await repository.listForUser("user-001");
  assert(list.length === 2, "Owner list should contain both paper aggregates.");
  assert(
    list[0].request.id === baseRequest.id &&
      list[1].request.id === secondRequest.id,
    "Paper aggregates should have deterministic creation-time ordering."
  );

  const terminalRepository = new InMemoryPaperTradingRepository();

  const cancellableRequest = createPaperFollowRequest({
    ...baseRequest,
    id: "paper-follow-cancel-001"
  });
  const cancellableCreated = await terminalRepository.compareAndSet({
    mutationId: "mutation-terminal-create-cancel-001",
    userId: cancellableRequest.userId,
    requestId: cancellableRequest.id,
    expectedRevision: null,
    nextRequest: cancellableRequest,
    nextPosition: null
  });
  assert(
    cancellableCreated.status === "applied" &&
      cancellableCreated.aggregate.revision === 1,
    "Cancellable paper aggregate create failed."
  );

  const cancelledRequest = cancelPaperFollowRequest(
    cancellableRequest,
    "2026-10-03T10:00:00+05:30"
  );
  const cancelledResult = await terminalRepository.compareAndSet({
    mutationId: "mutation-terminal-cancel-001",
    userId: cancellableRequest.userId,
    requestId: cancellableRequest.id,
    expectedRevision: 1,
    nextRequest: cancelledRequest,
    nextPosition: null
  });
  assert(
    cancelledResult.status === "applied" &&
      cancelledResult.aggregate.revision === 2 &&
      cancelledResult.aggregate.request.status === "cancelled" &&
      cancelledResult.aggregate.request.cancelledAt ===
        "2026-10-03T10:00:00+05:30" &&
      cancelledResult.aggregate.position === null,
    "Cancellation must atomically persist terminal request state without a position."
  );

  const expiringRequest = createPaperFollowRequest({
    ...baseRequest,
    id: "paper-follow-expire-001",
    createdAt: "2026-10-03T09:16:00+05:30"
  });
  const expiringCreated = await terminalRepository.compareAndSet({
    mutationId: "mutation-terminal-create-expire-001",
    userId: expiringRequest.userId,
    requestId: expiringRequest.id,
    expectedRevision: null,
    nextRequest: expiringRequest,
    nextPosition: null
  });
  assert(
    expiringCreated.status === "applied",
    "Expiring paper aggregate create failed."
  );

  const expiringAwait = preparePaperFollowForMarketData(
    expiringRequest,
    "2026-10-03T09:17:00+05:30"
  );
  const expiringPrepared = await terminalRepository.compareAndSet({
    mutationId: "mutation-terminal-prepare-expire-001",
    userId: expiringRequest.userId,
    requestId: expiringRequest.id,
    expectedRevision: 1,
    nextRequest: expiringAwait,
    nextPosition: null
  });
  assert(
    expiringPrepared.status === "applied" &&
      expiringPrepared.aggregate.revision === 2,
    "Expiring paper aggregate prepare failed."
  );

  const expiredRequest = expirePaperFollowRequest(
    expiringAwait,
    "2026-10-03T15:30:00+05:30"
  );
  const expiredResult = await terminalRepository.compareAndSet({
    mutationId: "mutation-terminal-expire-001",
    userId: expiringRequest.userId,
    requestId: expiringRequest.id,
    expectedRevision: 2,
    nextRequest: expiredRequest,
    nextPosition: null
  });
  assert(
    expiredResult.status === "applied" &&
      expiredResult.aggregate.revision === 3 &&
      expiredResult.aggregate.request.status === "expired" &&
      expiredResult.aggregate.request.expiredAt ===
        "2026-10-03T15:30:00+05:30" &&
      expiredResult.aggregate.position === null,
    "Expiry must atomically persist terminal request state without a position."
  );

  for (const forbidden of ["fetch(", "createClient(", "supabase.", "submitOrder("]) {
    const source = require("node:fs").readFileSync(
      "src/modules/paper-trading/in-memory-repository.ts",
      "utf8"
    );
    assert(
      !source.includes(forbidden),
      `In-memory paper repository must not activate persistence/provider behavior: ${forbidden}`
    );
  }

  console.log(
    "Paper trading repository tests passed: atomic aggregate writes, revision CAS, idempotent replay, cancel/expiry terminal states, active-position orphan protection, user isolation, defensive reads and stored P&L revalidation verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
