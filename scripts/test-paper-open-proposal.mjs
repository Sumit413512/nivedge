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
  join(tmpdir(), "nivedge-paper-open-proposal-")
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
      "src/modules/paper-trading/open-proposal.ts",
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
    `Paper open proposal compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    buildPaperOpenProposal
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "open-proposal.js"
    )
  );

  const request = preparePaperFollowForMarketData(
    createPaperFollowRequest({
      id: "paper-open-proposal-001",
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
    }),
    "2026-10-03T09:15:30+05:30"
  );

  const aggregate = {
    request,
    position: null,
    revision: 2
  };

  const input = {
    mutationId: "paper-open-mutation-001",
    positionId: "paper-position-001",
    plan: {
      opportunityVersionId: request.opportunityVersionId,
      direction: "long",
      quantity: 50,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    }
  };

  const unavailable = buildPaperOpenProposal(
    aggregate,
    {
      status: "market_data_unavailable",
      evaluatedAt: "2026-10-03T09:16:00+05:30",
      policyReference: "paper-quote-freshness-v1"
    },
    input
  );
  assert(
    unavailable.status === "not_ready" &&
      unavailable.evaluation.status === "market_data_unavailable",
    "Unavailable market data must remain a non-mutating not_ready result."
  );

  const waiting = buildPaperOpenProposal(
    aggregate,
    {
      status: "waiting",
      reason: "buy_ask_unavailable",
      freshnessPolicyReference: "paper-quote-freshness-v1",
      sourceReference: "provider-a:nfo:quote:001",
      evaluatedAt: "2026-10-03T09:16:00+05:30"
    },
    input
  );
  assert(
    waiting.status === "not_ready" &&
      waiting.evaluation.status === "waiting",
    "A fresh quote without an executable side price must stay waiting."
  );

  const unsupported = buildPaperOpenProposal(
    aggregate,
    {
      status: "unsupported",
      reason: "stop_order_requires_trigger_state"
    },
    input
  );
  assert(
    unsupported.status === "not_ready" &&
      unsupported.evaluation.status === "unsupported",
    "Unsupported paper order lifecycle must stay non-mutating."
  );

  const entryEvidence = createPaperFillEvidence({
    paperFollowRequestId: request.id,
    executionMode: "paper",
    methodologyVersion: "paper-top-of-book-fill-v1",
    marketDataSourceReference:
      "provider-a:nfo:quote:entry-001",
    referenceTimestamp: "2026-10-03T09:16:00+05:30",
    simulatedFillTimestamp: "2026-10-03T09:16:00.200+05:30",
    simulatedFillPrice: 101.1,
    quantity: 50,
    assumptions: [
      "Paper-only simulated fill; no broker order was submitted."
    ]
  });

  const proposal = buildPaperOpenProposal(
    aggregate,
    {
      status: "filled",
      evidence: entryEvidence,
      priceSource: "ask",
      freshnessPolicyReference: "paper-quote-freshness-v1"
    },
    input
  );

  assert(
    proposal.status === "proposed",
    "Filled market evaluation must produce an open mutation proposal."
  );
  assert(
    proposal.mutation.expectedRevision === 2 &&
      proposal.mutation.nextRequest.status === "active" &&
      proposal.mutation.nextPosition?.status === "open",
    "Proposal must be revision-bound and use the existing open lifecycle."
  );
  assert(
    proposal.mutation.nextPosition?.entryPrice === 101.1 &&
      proposal.mutation.nextPosition?.entryEvidence.paperFollowRequestId ===
        proposal.fill.evidence.paperFollowRequestId &&
      proposal.mutation.nextPosition?.entryEvidence.methodologyVersion ===
        proposal.fill.evidence.methodologyVersion &&
      proposal.mutation.nextPosition?.entryEvidence.marketDataSourceReference ===
        proposal.fill.evidence.marketDataSourceReference &&
      proposal.mutation.nextPosition?.entryEvidence.referenceTimestamp ===
        proposal.fill.evidence.referenceTimestamp &&
      proposal.mutation.nextPosition?.entryEvidence.simulatedFillTimestamp ===
        proposal.fill.evidence.simulatedFillTimestamp &&
      proposal.mutation.nextPosition?.entryEvidence.simulatedFillPrice ===
        proposal.fill.evidence.simulatedFillPrice &&
      proposal.mutation.nextPosition?.entryEvidence.quantity ===
        proposal.fill.evidence.quantity,
    "Proposal must preserve the simulated fill evidence semantically after domain revalidation."
  );
  assert(
    proposal.mutation.operationFingerprint?.startsWith(
      "paper-trading-operation-v1:"
    ),
    "Proposed open mutation must retain the retry-safe operation fingerprint."
  );

  const wrongRequestEvidence = createPaperFillEvidence({
    ...entryEvidence,
    paperFollowRequestId: "different-paper-follow"
  });
  assertTypeError(
    () =>
      buildPaperOpenProposal(
        aggregate,
        {
          status: "filled",
          evidence: wrongRequestEvidence,
          priceSource: "ask",
          freshnessPolicyReference: "paper-quote-freshness-v1"
        },
        input
      ),
    /paperFollowRequestId must match/
  );

  const lowFillEvidence = createPaperFillEvidence({
    ...entryEvidence,
    simulatedFillPrice: 94
  });
  assertTypeError(
    () =>
      buildPaperOpenProposal(
        aggregate,
        {
          status: "filled",
          evidence: lowFillEvidence,
          priceSource: "ask",
          freshnessPolicyReference: "paper-quote-freshness-v1"
        },
        input
      ),
    /stopLoss below the simulated entry fill/
  );

  const source = readFileSync(
    "src/modules/paper-trading/open-proposal.ts",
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
      `Paper open proposal must remain side-effect free: ${forbidden}`
    );
  }

  console.log(
    "Paper open proposal tests passed: non-fill states remain not_ready, filled evidence becomes a revision-bound open mutation, request/fill/plan binding is revalidated, and no persistence/provider side effect is activated."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
