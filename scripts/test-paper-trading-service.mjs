import { deepStrictEqual } from "node:assert/strict";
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
  join(tmpdir(), "nivedge-paper-service-")
);

try {
  const tscBinary = resolve("node_modules/typescript/bin/tsc");

  const compile = spawnSync(
    process.execPath,
    [
      tscBinary,
      "src/modules/paper-trading/service.ts",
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
      timeout: 60_000,
      windowsHide: true
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Paper service test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    executeCreatePaperTrading,
    executePreparePaperTrading,
    executeCancelPaperTrading,
    executeExpirePaperTrading,
    executeOpenPaperTrading,
    executeClosePaperTrading,
    readPaperTradingMark
  } = require(
    join(tempDir, "modules", "paper-trading", "service.js")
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

  const repository = new InMemoryPaperTradingRepository();

  const createInput = {
    mutationId: "service-create-001",
    request: {
      id: "paper-service-001",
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
  };

  const scope = {
    userId: "user-001",
    requestId: "paper-service-001"
  };

  const created = await executeCreatePaperTrading(
    repository,
    createInput
  );
  assert(
    created.status === "applied" &&
      created.aggregate.revision === 1 &&
      created.aggregate.request.status === "draft",
    "Service create must atomically create revision 1."
  );

  const createReplay = await executeCreatePaperTrading(
    repository,
    createInput
  );
  assert(
    createReplay.status === "already_applied" &&
      createReplay.aggregate.revision === 1,
    "Exact create retry must resolve from the stored replay receipt."
  );

  await assertTypeError(
    () =>
      executeCreatePaperTrading(repository, {
        ...createInput,
        request: {
          ...createInput.request,
          orderDraft: {
            ...createInput.request.orderDraft,
            quantity: 25
          }
        }
      }),
    /different paper trading operation/
  );

  const prepareInput = {
    mutationId: "service-prepare-001",
    preparedAt: "2026-10-03T09:16:00+05:30"
  };

  const prepared = await executePreparePaperTrading(
    repository,
    scope,
    prepareInput
  );
  assert(
    prepared.status === "applied" &&
      prepared.aggregate.revision === 2 &&
      prepared.aggregate.request.status === "awaiting_market_data",
    "Service prepare must advance the aggregate to awaiting_market_data."
  );

  const prepareReplay = await executePreparePaperTrading(
    repository,
    scope,
    prepareInput
  );
  assert(
    prepareReplay.status === "already_applied" &&
      prepareReplay.aggregate.revision === 2,
    "Prepare retry must remain idempotent after aggregate state advances."
  );

  await assertTypeError(
    () =>
      executePreparePaperTrading(repository, scope, {
        ...prepareInput,
        preparedAt: "2026-10-03T09:17:00+05:30"
      }),
    /different paper trading operation/
  );

  const foreignRead = await executePreparePaperTrading(
    repository,
    {
      userId: "user-002",
      requestId: scope.requestId
    },
    {
      mutationId: "foreign-prepare-001",
      preparedAt: "2026-10-03T09:18:00+05:30"
    }
  );
  assert(
    foreignRead.status === "not_found",
    "Cross-user service access must be masked as not_found."
  );

  const missingRead = await executePreparePaperTrading(
    repository,
    {
      userId: "user-001",
      requestId: "missing-paper-request"
    },
    {
      mutationId: "missing-prepare-001",
      preparedAt: "2026-10-03T09:18:00+05:30"
    }
  );
  assert(
    missingRead.status === "not_found",
    "Unknown paper request must return not_found."
  );

  const entryEvidence = createPaperFillEvidence({
    paperFollowRequestId: scope.requestId,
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

  const openInput = {
    mutationId: "service-open-001",
    positionId: "paper-position-service-001",
    plan: {
      opportunityVersionId: "opportunity-version-001",
      direction: "long",
      quantity: 50,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    },
    entryEvidence
  };

  const opened = await executeOpenPaperTrading(
    repository,
    scope,
    openInput
  );
  assert(
    opened.status === "applied" &&
      opened.aggregate.revision === 3 &&
      opened.aggregate.request.status === "active" &&
      opened.aggregate.position?.status === "open",
    "Service open must atomically create the active/open paper position."
  );

  const openReplay = await executeOpenPaperTrading(
    repository,
    scope,
    openInput
  );
  assert(
    openReplay.status === "already_applied" &&
      openReplay.aggregate.revision === 3,
    "Open retry must resolve idempotently after the position exists."
  );

  const mark = await readPaperTradingMark(
    repository,
    scope,
    {
      positionId: "paper-position-service-001",
      methodologyVersion: "paper-mark-v1",
      marketDataSourceReference:
        "market-feed:nfo:nifty:2026-10-03",
      markedAt: "2026-10-03T09:20:00+05:30",
      markPrice: 104
    }
  );
  assert(
    mark.status === "ok" &&
      mark.result.revision === 3 &&
      mark.result.mark.unrealizedPnl === 150 &&
      mark.result.mark.exitTrigger === "none",
    "Service mark must remain read-only and preserve domain P&L."
  );

  const exitEvidence = createPaperFillEvidence({
    paperFollowRequestId: scope.requestId,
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

  const closeInput = {
    mutationId: "service-close-001",
    exitEvidence,
    exitReason: "manual"
  };

  const closed = await executeClosePaperTrading(
    repository,
    scope,
    closeInput
  );
  assert(
    closed.status === "applied" &&
      closed.aggregate.revision === 4 &&
      closed.aggregate.request.status === "completed" &&
      closed.aggregate.position?.status === "closed" &&
      closed.aggregate.position.realizedPnl === 400,
    "Service close must atomically persist the completed/closed state."
  );

  const closeReplay = await executeClosePaperTrading(
    repository,
    scope,
    closeInput
  );
  assert(
    closeReplay.status === "already_applied" &&
      closeReplay.aggregate.revision === 4,
    "Close retry must remain idempotent after completion."
  );

  let casCalls = 0;
  const conflictRepository = {
    async findByRequestId() {
      return created.aggregate;
    },
    async listForUser() {
      return [];
    },
    async findMutationReceipt() {
      return null;
    },
    async compareAndSet() {
      casCalls += 1;
      return {
        status: "conflict",
        currentRevision: 2
      };
    }
  };

  const conflict = await executePreparePaperTrading(
    conflictRepository,
    scope,
    {
      mutationId: "service-conflict-001",
      preparedAt: "2026-10-03T09:16:00+05:30"
    }
  );
  assert(
    conflict.status === "conflict" &&
      conflict.currentRevision === 2,
    "Service must return repository CAS conflict unchanged."
  );
  assert(
    casCalls === 1,
    "Service must never auto-retry a CAS conflict."
  );

  for (const [operation, execute, input] of [
    ["prepare", executePreparePaperTrading, prepareInput],
    ["cancel", executeCancelPaperTrading, {
      mutationId: "scope-cancel", cancelledAt: "2026-10-03T09:18:00+05:30"
    }],
    ["expire", executeExpirePaperTrading, {
      mutationId: "scope-expire", expiredAt: "2026-10-03T15:30:00+05:30"
    }],
    ["open", executeOpenPaperTrading, openInput],
    ["close", executeClosePaperTrading, closeInput]
  ]) {
    const mutableScope = { ...scope };
    let reads = 0;
    const scopedRepository = {
      ...conflictRepository,
      async findMutationReceipt() {
        await Promise.resolve();
        mutableScope.userId = "different-owner";
        mutableScope.requestId = "different-request";
        return null;
      },
      async findByRequestId(userId, requestId) {
        reads += 1;
        assert(userId === scope.userId && requestId === scope.requestId,
          `${operation} must retain the original owner/request scope across receipt lookup.`);
        return null;
      },
      async compareAndSet() { throw new Error("Missing scoped request must not write."); }
    };
    const result = await execute(scopedRepository, mutableScope, input);
    assert(result.status === "not_found" && reads === 1,
      `${operation} must perform one lookup and preserve the missing-record result.`);
    assert(mutableScope.userId === "different-owner",
      "Service must not freeze or overwrite caller-owned scope.");
  }

  const planners = require(join(tempDir, "modules", "paper-trading", "commands.js"));
  const snapshotCases = [
    ["prepare", executePreparePaperTrading, planners.planPreparePaperTradingMutation,
      created.aggregate, prepareInput,
      input => { input.preparedAt = "2026-10-03T09:19:00+05:30"; }],
    ["cancel", executeCancelPaperTrading, planners.planCancelPaperTradingMutation,
      created.aggregate, { mutationId: "snapshot-cancel", cancelledAt: "2026-10-03T09:18:00+05:30" },
      input => { input.cancelledAt = "2026-10-03T09:19:00+05:30"; }],
    ["expire", executeExpirePaperTrading, planners.planExpirePaperTradingMutation,
      created.aggregate, { mutationId: "snapshot-expire", expiredAt: "2026-10-03T15:30:00+05:30" },
      input => { input.expiredAt = "2026-10-03T15:31:00+05:30"; }],
    ["open", executeOpenPaperTrading, planners.planOpenPaperTradingMutation,
      prepared.aggregate, openInput,
      input => {
        input.positionId = "changed-position";
        input.plan.intendedEntry = 101;
        input.entryEvidence.simulatedFillPrice = 101;
        input.entryEvidence.assumptions.push("Changed while awaiting.");
      }],
    ["close", executeClosePaperTrading, planners.planClosePaperTradingMutation,
      opened.aggregate, closeInput,
      input => {
        input.exitEvidence.simulatedFillPrice = 108;
        input.exitEvidence.assumptions.push("Changed while awaiting.");
      }]
  ];
  for (const [operation, execute, plan, aggregate, input, mutatePayload] of snapshotCases) {
    for (const waitPhase of ["receipt", "aggregate"]) {
      const mutableInput = structuredClone(input);
      const expectedMutation = plan(aggregate, structuredClone(mutableInput));
      let committed = null;
      let writes = 0;
      const mutate = () => {
        mutableInput.mutationId = "changed-during-await";
        mutatePayload(mutableInput);
      };
      const result = await execute({
        ...conflictRepository,
        async findMutationReceipt() {
          await Promise.resolve();
          if (waitPhase === "receipt") mutate();
          return null;
        },
        async findByRequestId() {
          await Promise.resolve();
          if (waitPhase === "aggregate") mutate();
          return aggregate;
        },
        async compareAndSet(mutation) {
          writes += 1;
          committed = mutation;
          return { status: "conflict", currentRevision: aggregate.revision };
        }
      }, scope, mutableInput);
      deepStrictEqual(committed, expectedMutation,
        `${operation} must plan the original payload across ${waitPhase} await.`);
      assert(result.status === "conflict" && writes === 1,
        "Input isolation must preserve single-attempt conflict behavior.");
      assert(mutableInput.mutationId === "changed-during-await",
        "Input capture must not freeze or overwrite caller-owned data.");
    }
  }

  const mutableMark = {
    positionId: openInput.positionId,
    methodologyVersion: "paper-mark-v1",
    marketDataSourceReference: "fixture:mark",
    markedAt: "2026-10-03T09:20:00+05:30",
    markPrice: 104
  };
  const isolatedMark = await readPaperTradingMark({
    ...conflictRepository,
    async findByRequestId() {
      await Promise.resolve();
      mutableMark.markPrice = 110;
      mutableMark.marketDataSourceReference = "changed-source";
      return opened.aggregate;
    },
    async compareAndSet() { throw new Error("Mark must remain read-only."); }
  }, scope, mutableMark);
  assert(isolatedMark.status === "ok" && isolatedMark.result.mark.markPrice === 104 &&
    isolatedMark.result.mark.marketDataSourceReference === "fixture:mark" &&
    mutableMark.markPrice === 110,
  "Mark price and provenance must retain the original evidence across lookup.");

  let forbiddenWrites = 0;
  for (const request of [
    { ...created.aggregate.request, userId: "wrong-owner" },
    { ...created.aggregate.request, id: "wrong-request" }
  ]) {
    const corruptRepository = {
      ...conflictRepository,
      async findByRequestId() { return { ...created.aggregate, request }; },
      async compareAndSet() {
        forbiddenWrites += 1;
        throw new Error("Out-of-scope aggregate must never reach persistence.");
      }
    };
    await assertTypeError(
      () => executePreparePaperTrading(corruptRepository, scope, prepareInput),
      /outside the requested owner\/request scope/
    );
    await assertTypeError(
      () => readPaperTradingMark(corruptRepository, scope, {}),
      /outside the requested owner\/request scope/
    );
  }
  assert(forbiddenWrites === 0, "Corrupt aggregate identity must be rejected before writes.");

  const validReceipt = await repository.findMutationReceipt(scope.userId, createInput.mutationId);
  assert(validReceipt !== null, "Fixture must contain the successful create receipt.");
  for (const corruptReceipt of [
    { ...validReceipt, userId: "wrong-owner" },
    { ...validReceipt, mutationId: "wrong-mutation" },
    { ...validReceipt, requestId: "wrong-request" },
    { ...validReceipt, operationFingerprint: "wrong-operation" },
    { ...validReceipt, aggregate: {
      ...validReceipt.aggregate,
      request: { ...validReceipt.aggregate.request, userId: "wrong-owner" }
    } },
    { ...validReceipt, aggregate: {
      ...validReceipt.aggregate,
      request: { ...validReceipt.aggregate.request, id: "wrong-request" }
    } }
  ]) {
    await assertTypeError(() => executeCreatePaperTrading({
      ...conflictRepository,
      async findMutationReceipt() { return corruptReceipt; },
      async findByRequestId() { throw new Error("Invalid receipt must stop before lookup."); },
      async compareAndSet() { throw new Error("Invalid receipt must stop before writes."); }
    }, createInput), /outside the requested|different paper trading operation/);
  }

  const source = readFileSync(
    "src/modules/paper-trading/service.ts",
    "utf8"
  );
  for (const forbidden of [
    "Date.now",
    "Math.random",
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "setTimeout(",
    "setInterval("
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper service must not activate hidden runtime behavior: ${forbidden}`
    );
  }

  console.log(
    "Paper trading service tests passed: stable scope/payload across awaits, nested fill/plan and mark isolation, aggregate/receipt identity validation, idempotent retries and single-attempt conflicts verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
