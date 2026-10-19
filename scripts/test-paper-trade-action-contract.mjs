import { rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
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
  join(tmpdir(), "nivedge-paper-action-contract-")
);

try {
  const tscBinary = resolve("node_modules/typescript/bin/tsc");
  const outputDir = join(tempDir, "out");
  const testTsconfig = join(tempDir, "tsconfig.json");

  writeFileSync(
    testTsconfig,
    JSON.stringify(
      {
        extends: resolve("tsconfig.json"),
        compilerOptions: {
          noEmit: false,
          incremental: false,
          module: "nodenext",
          moduleResolution: "nodenext",
          outDir: outputDir,
          rootDir: resolve("src"),
          plugins: []
        },
        include: [
          resolve("src/modules/paper-trading/action-policy.ts"),
          resolve("src/modules/paper-trading/action-resolver.ts"),
          resolve("src/modules/paper-trading/verified-mutation-scope.ts")
        ],
        exclude: [resolve("node_modules")]
      },
      null,
      2
    )
  );

  const compile = spawnSync(
    process.execPath,
    [tscBinary, "--project", testTsconfig],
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
    `Paper Trade action contract compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    availablePaperTradeUserActions,
    createPaperTradeActionEnvelope,
    planPaperTradeUserAction
  } = require(
    join(outputDir, "modules", "paper-trading", "action-policy.js")
  );
  const {
    resolvePaperTradeUserAction
  } = require(
    join(outputDir, "modules", "paper-trading", "action-resolver.js")
  );
  const {
    createPaperTradeMutationScopeFromVerifiedIdentity
  } = require(
    join(
      outputDir,
      "modules",
      "paper-trading",
      "verified-mutation-scope.js"
    )
  );
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    createPaperFillEvidence
  } = require(join(outputDir, "domain", "paper-follow.js"));
  const {
    createPaperTradePlan,
    openPaperPosition
  } = require(join(outputDir, "domain", "paper-trading.js"));

  const baseEnvelope = createPaperTradeActionEnvelope({
    actionId: "paper-action-001",
    requestId: "paper-request-001",
    action: "start",
    requestedAt: "2026-10-06T18:20:00+05:30"
  });
  assert(
    Object.isFrozen(baseEnvelope) &&
      baseEnvelope.actionId === "paper-action-001",
    "Action envelope must normalize and freeze stable retry identity."
  );
  assertTypeError(
    () =>
      createPaperTradeActionEnvelope({
        ...baseEnvelope,
        requestedAt: "not-a-time"
      }),
    /requestedAt/
  );

  assert(
    JSON.stringify(availablePaperTradeUserActions("draft")) ===
      JSON.stringify(["start", "cancel"]),
    "Draft Paper Trades must expose Start and Cancel only."
  );
  assert(
    JSON.stringify(
      availablePaperTradeUserActions("awaiting_market_data")
    ) === JSON.stringify(["cancel"]),
    "Waiting Paper Trades must expose Cancel only."
  );
  assert(
    JSON.stringify(availablePaperTradeUserActions("active")) ===
      JSON.stringify(["close"]),
    "Active Paper Trades must expose Close only."
  );
  for (const terminal of ["completed", "cancelled", "expired"]) {
    assert(
      availablePaperTradeUserActions(terminal).length === 0,
      `${terminal} Paper Trades must expose no user mutation.`
    );
  }

  const startPlan = planPaperTradeUserAction(
    "draft",
    baseEnvelope
  );
  assert(
    startPlan.status === "ready" &&
      startPlan.kind === "prepare" &&
      startPlan.input.mutationId === baseEnvelope.actionId &&
      startPlan.input.preparedAt === baseEnvelope.requestedAt,
    "Start action must map deterministically to the prepare mutation input."
  );
  const cancelledPlan = planPaperTradeUserAction(
    "draft",
    {
      ...baseEnvelope,
      action: "cancel"
    }
  );
  assert(
    cancelledPlan.status === "ready" &&
      cancelledPlan.kind === "cancel" &&
      cancelledPlan.input.cancelledAt === baseEnvelope.requestedAt,
    "Cancel action must map deterministically to the cancel mutation input."
  );
  const disallowed = planPaperTradeUserAction(
    "active",
    baseEnvelope
  );
  assert(
    disallowed.status === "not_allowed" &&
      disallowed.action === "start" &&
      disallowed.requestStatus === "active",
    "Invalid user transitions must be explicit not_allowed results."
  );
  const closePlan = planPaperTradeUserAction(
    "active",
    {
      ...baseEnvelope,
      action: "close"
    }
  );
  assert(
    closePlan.status === "market_evaluation_required" &&
      closePlan.exitReason === "manual" &&
      closePlan.mutationId === baseEnvelope.actionId,
    "Manual Close must stop at market-evaluation-required instead of fabricating an exit fill."
  );

  const verifiedIdentity = {
    userId: "verified-user-001",
    email: "trader@example.com",
    assuranceLevel: "aal1",
    authenticationMethods: [
      { method: "password", timestamp: 1 }
    ],
    appMetadata: {
      role: "trader",
      must_not_flow: "private"
    }
  };
  const scope =
    createPaperTradeMutationScopeFromVerifiedIdentity(
      verifiedIdentity,
      "paper-request-001"
    );
  assert(
    scope.userId === "verified-user-001" &&
      scope.requestId === "paper-request-001" &&
      !Object.hasOwn(scope, "email") &&
      !Object.hasOwn(scope, "appMetadata"),
    "Mutation scope must carry only verified owner ID plus request lookup key."
  );

  let blockedIdentityCalls = 0;
  const blockedResult = await resolvePaperTradeUserAction(
    {
      source: {
        status: "persistence_unavailable",
        reason: "environment_unverified"
      },
      async loadVerifiedIdentity() {
        blockedIdentityCalls += 1;
        throw new Error("Auth must not run while persistence is blocked.");
      }
    },
    baseEnvelope
  );
  assert(
    blockedResult.status === "persistence_unavailable" &&
      blockedIdentityCalls === 0,
    "Persistence gate must return before Auth or repository work."
  );

  let unauthRepositoryCalls = 0;
  const unauthenticated = await resolvePaperTradeUserAction(
    {
      source: {
        status: "ready",
        repository: {
          async findByRequestId() {
            unauthRepositoryCalls += 1;
            return null;
          },
          async listForUser() { return []; },
          async findMutationReceipt() { return null; },
          async compareAndSet() {
            throw new Error("Mutation is outside this resolver.");
          }
        }
      },
      async loadVerifiedIdentity() {
        return null;
      }
    },
    baseEnvelope
  );
  assert(
    unauthenticated.status === "authentication_required" &&
      unauthRepositoryCalls === 0,
    "Unauthenticated action resolution must fail before repository access."
  );

  const draftRequest = createPaperFollowRequest({
    id: "paper-request-001",
    userId: verifiedIdentity.userId,
    opportunityVersionId: "opportunity-version-001",
    orderDraft: {
      instrument: {
        market: "NFO",
        symbol: "NIFTY26OCT22000CE",
        instrumentId: "NFO:NIFTY26OCT22000CE"
      },
      side: "buy",
      quantity: 50,
      orderType: "market",
      productType: "intraday",
      validity: "day"
    },
    createdAt: "2026-10-06T09:15:00+05:30",
    expiresAt: "2026-10-06T15:30:00+05:30"
  });
  const draftAggregate = {
    request: draftRequest,
    position: null,
    revision: 1
  };

  const repositoryFor = (aggregate) => ({
    async findByRequestId(userId, requestId) {
      if (
        userId !== aggregate.request.userId ||
        requestId !== aggregate.request.id
      ) {
        return null;
      }
      return aggregate;
    },
    async listForUser() { return [aggregate]; },
    async findMutationReceipt() { return null; },
    async compareAndSet() {
      throw new Error(
        "Action resolver must never apply a repository mutation."
      );
    }
  });

  const draftResolved = await resolvePaperTradeUserAction(
    {
      source: {
        status: "ready",
        repository: repositoryFor(draftAggregate)
      },
      async loadVerifiedIdentity() {
        return verifiedIdentity;
      }
    },
    baseEnvelope
  );
  assert(
    draftResolved.status === "resolved" &&
      draftResolved.scope.userId === verifiedIdentity.userId &&
      draftResolved.aggregate.revision === 1 &&
      draftResolved.plan.status === "ready" &&
      draftResolved.plan.kind === "prepare",
    "Ready draft resolution must preserve owner scope and return the deterministic prepare plan."
  );

  const mutableEnvelope = { ...baseEnvelope };
  const snapshotResolved = await resolvePaperTradeUserAction(
    {
      source: {
        status: "ready",
        repository: {
          ...repositoryFor(draftAggregate),
          async findByRequestId(userId, requestId) {
            await Promise.resolve();
            Object.assign(mutableEnvelope, {
              requestId: "different-request",
              actionId: "different-action",
              action: "cancel",
              requestedAt: "2026-10-06T18:25:00+05:30"
            });
            return repositoryFor(draftAggregate).findByRequestId(userId, requestId);
          }
        }
      },
      async loadVerifiedIdentity() { return verifiedIdentity; }
    },
    mutableEnvelope
  );
  assert(
    snapshotResolved.status === "resolved" &&
      snapshotResolved.scope.requestId === baseEnvelope.requestId &&
      snapshotResolved.plan.status === "ready" &&
      snapshotResolved.plan.kind === "prepare" &&
      snapshotResolved.plan.input.mutationId === baseEnvelope.actionId &&
      snapshotResolved.plan.input.preparedAt === baseEnvelope.requestedAt,
    "Repository awaits must not let caller mutation change the checked action or retry identity."
  );
  assert(
    !Object.isFrozen(mutableEnvelope) && mutableEnvelope.actionId === "different-action",
    "Resolver must copy the action rather than freeze or overwrite caller-owned input."
  );

  let malformedRepositoryCalls = 0;
  const validationRuntime = {
    source: {
      status: "ready",
      repository: {
        ...repositoryFor(draftAggregate),
        async findByRequestId() {
          malformedRepositoryCalls += 1;
          return null;
        }
      }
    },
    async loadVerifiedIdentity() { return verifiedIdentity; }
  };
  for (const invalid of [
    { ...baseEnvelope, action: "submit_live" },
    { ...baseEnvelope, actionId: " " },
    { ...baseEnvelope, requestId: " " },
    { ...baseEnvelope, requestedAt: "not-a-time" }
  ]) {
    await rejects(() => resolvePaperTradeUserAction(validationRuntime, invalid), TypeError);
  }
  assert(malformedRepositoryCalls === 0,
    "Malformed actions must be rejected before any aggregate lookup, including missing requests.");

  const normalizedEnvelope = {
    ...baseEnvelope,
    requestId: ` ${baseEnvelope.requestId} `,
    actionId: ` ${baseEnvelope.actionId} `
  };
  const normalizedResolution = await resolvePaperTradeUserAction({
    ...validationRuntime,
    source: { status: "ready", repository: repositoryFor(draftAggregate) }
  }, normalizedEnvelope);
  assert(normalizedResolution.status === "resolved" &&
    normalizedResolution.scope.requestId === baseEnvelope.requestId &&
    normalizedResolution.plan.status === "ready" &&
    normalizedResolution.plan.kind === "prepare" &&
    normalizedResolution.plan.input.mutationId === baseEnvelope.actionId,
  "Lookup and action planning must share normalized request and retry identity.");

  const missingOwner = await resolvePaperTradeUserAction(
    {
      source: {
        status: "ready",
        repository: repositoryFor(draftAggregate)
      },
      async loadVerifiedIdentity() {
        return {
          ...verifiedIdentity,
          userId: "other-user"
        };
      }
    },
    baseEnvelope
  );
  assert(
    missingOwner.status === "not_found",
    "Cross-user request IDs must stay non-leaky not_found."
  );

  const preparedRequest = preparePaperFollowForMarketData(
    draftRequest,
    "2026-10-06T09:16:00+05:30"
  );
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
    entryEvidence: createPaperFillEvidence({
      paperFollowRequestId: preparedRequest.id,
      executionMode: "paper",
      methodologyVersion: "paper-action-test-v1",
      marketDataSourceReference: "fixture:entry",
      referenceTimestamp: "2026-10-06T09:17:00+05:30",
      simulatedFillTimestamp: "2026-10-06T09:17:00.100+05:30",
      simulatedFillPrice: 100,
      quantity: 50,
      assumptions: ["Fixture only."]
    })
  });
  const activeAggregate = {
    request: opened.request,
    position: opened.position,
    revision: 3
  };
  const closeResolved = await resolvePaperTradeUserAction(
    {
      source: {
        status: "ready",
        repository: repositoryFor(activeAggregate)
      },
      async loadVerifiedIdentity() {
        return verifiedIdentity;
      }
    },
    {
      ...baseEnvelope,
      action: "close"
    }
  );
  assert(
    closeResolved.status === "resolved" &&
      closeResolved.plan.status === "market_evaluation_required" &&
      closeResolved.aggregate.position?.status === "open",
    "Active Close resolution must stop before quote evaluation or state mutation."
  );

  const mutableClose = { ...baseEnvelope, action: "close" };
  const snapshottedClose = await resolvePaperTradeUserAction({
    source: {
      status: "ready",
      repository: {
        ...repositoryFor(activeAggregate),
        async findByRequestId(userId, requestId) {
          await Promise.resolve();
          mutableClose.requestId = "unrelated-request";
          mutableClose.actionId = "unrelated-action";
          mutableClose.requestedAt = "not-a-time";
          return repositoryFor(activeAggregate).findByRequestId(userId, requestId);
        }
      }
    },
    async loadVerifiedIdentity() { return verifiedIdentity; }
  }, mutableClose);
  assert(snapshottedClose.status === "resolved" &&
    snapshottedClose.plan.status === "market_evaluation_required" &&
    snapshottedClose.plan.requestId === snapshottedClose.scope.requestId &&
    snapshottedClose.plan.requestId === baseEnvelope.requestId &&
    snapshottedClose.plan.mutationId === baseEnvelope.actionId &&
    snapshottedClose.plan.requestedAt === baseEnvelope.requestedAt,
  "Close planning must retain the exact request, retry identity and time validated before lookup.");

  const corruptOwnerRepository = {
    ...repositoryFor(draftAggregate),
    async findByRequestId() {
      return {
        ...draftAggregate,
        request: {
          ...draftAggregate.request,
          userId: "wrong-owner"
        }
      };
    }
  };
  let corruptOwnerError = null;
  try {
    await resolvePaperTradeUserAction(
      {
        source: {
          status: "ready",
          repository: corruptOwnerRepository
        },
        async loadVerifiedIdentity() {
          return verifiedIdentity;
        }
      },
      baseEnvelope
    );
  } catch (error) {
    corruptOwnerError = error;
  }
  assert(
    corruptOwnerError instanceof TypeError &&
      /outside the verified owner\/request scope/.test(
        corruptOwnerError.message
      ),
    "Resolver must reject a repository that violates verified owner scope."
  );

  const corruptRevisionRepository = repositoryFor({
    ...draftAggregate,
    revision: 0
  });
  let corruptRevisionError = null;
  try {
    await resolvePaperTradeUserAction(
      {
        source: {
          status: "ready",
          repository: corruptRevisionRepository
        },
        async loadVerifiedIdentity() {
          return verifiedIdentity;
        }
      },
      baseEnvelope
    );
  } catch (error) {
    corruptRevisionError = error;
  }
  assert(
    corruptRevisionError instanceof TypeError &&
      /revision must be a positive safe integer/.test(
        corruptRevisionError.message
      ),
    "Resolver must fail closed on an invalid repository aggregate revision."
  );

  const policySource = readFileSync(
    "src/modules/paper-trading/action-policy.ts",
    "utf8"
  );
  const resolverSource = readFileSync(
    "src/modules/paper-trading/action-resolver.ts",
    "utf8"
  );
  for (const forbidden of [
    "compareAndSet(",
    "readQuote(",
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "Date.now",
    "Math.random",
    "setTimeout(",
    "setInterval("
  ]) {
    assert(
      !policySource.includes(forbidden) &&
        !resolverSource.includes(forbidden),
      `Paper Trade action contract must remain non-applying and provider-neutral: ${forbidden}`
    );
  }

  console.log(
    "Paper Trade action contract tests passed: immutable pre-lookup action snapshots, asynchronous mutation isolation, malformed-input rejection, persistence/auth gates, owner scope, revision validation and non-applying close resolution verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
