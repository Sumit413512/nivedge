import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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
  join(tmpdir(), "nivedge-paper-close-proposal-")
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
      "src/modules/paper-trading/close-proposal.ts",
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
    `Paper close proposal compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    createPaperTradePlan,
    openPaperPosition
  } = require(join(tempDir, "domain", "paper-trading.js"));
  const {
    buildPaperCloseProposal
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "close-proposal.js"
    )
  );

  const draft = createPaperFollowRequest({
    id: "paper-close-proposal-001",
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
      orderType: "market",
      productType: "intraday",
      validity: "day"
    },
    createdAt: "2026-10-03T09:15:00+05:30",
    expiresAt: "2026-10-03T15:30:00+05:30"
  });
  const prepared = preparePaperFollowForMarketData(
    draft,
    "2026-10-03T09:15:30+05:30"
  );

  const opened = openPaperPosition({
    id: "paper-position-close-001",
    request: prepared,
    plan: createPaperTradePlan({
      opportunityVersionId: prepared.opportunityVersionId,
      direction: "long",
      quantity: 50,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    }),
    entryEvidence: createPaperFillEvidence({
      paperFollowRequestId: prepared.id,
      executionMode: "paper",
      methodologyVersion: "paper-entry-v1",
      marketDataSourceReference: "fixture:entry",
      referenceTimestamp: "2026-10-03T09:16:00+05:30",
      simulatedFillTimestamp: "2026-10-03T09:16:00.200+05:30",
      simulatedFillPrice: 100,
      quantity: 50,
      assumptions: ["Fixture entry."]
    })
  });

  const aggregate = {
    request: opened.request,
    position: opened.position,
    revision: 3
  };

  const mutationInput = {
    mutationId: "paper-close-mutation-001"
  };

  const unavailable = buildPaperCloseProposal(
    aggregate,
    {
      status: "market_data_unavailable",
      evaluatedAt: "2026-10-03T09:20:00+05:30",
      policyReference: "paper-exit-freshness-v1"
    },
    mutationInput
  );
  assert(
    unavailable.status === "not_ready" &&
      unavailable.evaluation.status === "market_data_unavailable",
    "Unavailable exit market data must remain non-mutating."
  );

  const waiting = buildPaperCloseProposal(
    aggregate,
    {
      status: "waiting",
      reason: "target_not_reached",
      exitReason: "target",
      freshnessPolicyReference: "paper-exit-freshness-v1",
      sourceReference: "fixture:waiting",
      evaluatedAt: "2026-10-03T09:20:00+05:30"
    },
    mutationInput
  );
  assert(
    waiting.status === "not_ready" &&
      waiting.evaluation.status === "waiting",
    "Exit trigger not reached must remain a not_ready result."
  );

  const unsupported = buildPaperCloseProposal(
    {
      ...aggregate,
      position: {
        ...aggregate.position,
        target: null
      }
    },
    {
      status: "unsupported",
      reason: "target_not_configured",
      exitReason: "target"
    },
    mutationInput
  );
  assert(
    unsupported.status === "not_ready" &&
      unsupported.evaluation.status === "unsupported",
    "Unsupported exit lifecycle must stay non-mutating."
  );

  const exitEvidence = createPaperFillEvidence({
    paperFollowRequestId: opened.request.id,
    executionMode: "paper",
    methodologyVersion: "paper-exit-v1",
    marketDataSourceReference: "fixture:exit",
    referenceTimestamp: "2026-10-03T09:30:00+05:30",
    simulatedFillTimestamp: "2026-10-03T09:30:00.100+05:30",
    simulatedFillPrice: 105,
    quantity: 50,
    assumptions: ["Fixture exit."]
  });

  const proposal = buildPaperCloseProposal(
    aggregate,
    {
      status: "filled",
      evidence: exitEvidence,
      priceSource: "bid",
      exitReason: "manual",
      freshnessPolicyReference: "paper-exit-freshness-v1"
    },
    mutationInput
  );

  assert(
    proposal.status === "proposed",
    "Filled exit evaluation must produce a close mutation proposal."
  );
  assert(
    proposal.mutation.expectedRevision === 3 &&
      proposal.mutation.nextRequest.status === "completed" &&
      proposal.mutation.nextPosition?.status === "closed",
    "Close proposal must be revision-bound and use the existing close lifecycle."
  );
  assert(
    proposal.mutation.nextPosition?.exitPrice === 105 &&
      proposal.mutation.nextPosition?.exitReason === "manual" &&
      proposal.mutation.nextPosition?.realizedPnl === 250,
    "Close proposal must derive the closed position and realized P&L from exit evidence."
  );
  assert(
    proposal.mutation.nextPosition?.exitEvidence.paperFollowRequestId ===
      exitEvidence.paperFollowRequestId &&
      proposal.mutation.nextPosition?.exitEvidence.marketDataSourceReference ===
        exitEvidence.marketDataSourceReference &&
      proposal.mutation.nextPosition?.exitEvidence.simulatedFillTimestamp ===
        exitEvidence.simulatedFillTimestamp &&
      proposal.mutation.nextPosition?.exitEvidence.simulatedFillPrice ===
        exitEvidence.simulatedFillPrice,
    "Close proposal must preserve exit fill evidence semantically after validation."
  );
  assert(
    proposal.mutation.operationFingerprint?.startsWith(
      "paper-trading-operation-v1:"
    ),
    "Close proposal must retain the retry-safe operation fingerprint."
  );

  const wrongRequestEvidence = createPaperFillEvidence({
    ...exitEvidence,
    paperFollowRequestId: "different-paper-request"
  });
  assertTypeError(
    () =>
      buildPaperCloseProposal(
        aggregate,
        {
          status: "filled",
          evidence: wrongRequestEvidence,
          priceSource: "bid",
          exitReason: "manual",
          freshnessPolicyReference: "paper-exit-freshness-v1"
        },
        mutationInput
      ),
    /paperFollowRequestId must match/
  );

  assertTypeError(
    () =>
      buildPaperCloseProposal(
        {
          ...aggregate,
          request: proposal.mutation.nextRequest,
          position: proposal.mutation.nextPosition,
          revision: 4
        },
        {
          status: "filled",
          evidence: exitEvidence,
          priceSource: "bid",
          exitReason: "manual",
          freshnessPolicyReference: "paper-exit-freshness-v1"
        },
        {
          mutationId: "paper-close-mutation-002"
        }
      ),
    /must be open/
  );

  const source = readFileSync(
    "src/modules/paper-trading/close-proposal.ts",
    "utf8"
  );
  for (const forbidden of [
    "compareAndSet(",
    "findByRequestId(",
    "readQuote(",
    "fetch(",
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
      `Paper close proposal must remain side-effect free: ${forbidden}`
    );
  }

  console.log(
    "Paper close proposal tests passed: non-fill exit states remain not_ready, filled evidence becomes a revision-bound close mutation, realized P&L and evidence binding are revalidated, and no persistence/provider side effect is activated."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
