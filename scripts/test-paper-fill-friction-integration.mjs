import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function closeTo(actual, expected, tolerance = 1e-8) {
  return Math.abs(actual - expected) <= tolerance;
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
  join(tmpdir(), "nivedge-paper-fill-friction-")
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
      "src/modules/paper-trading/fill-decision.ts",
      "src/modules/paper-trading/exit-fill-decision.ts",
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
    `Paper fill friction integration compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    requireFreshMarketQuote,
    validateMarketQuoteObservation
  } = require(join(tempDir, "domain", "market-data.js"));
  const {
    createPaperTradePlan,
    openPaperPosition,
    closePaperPosition
  } = require(join(tempDir, "domain", "paper-trading.js"));
  const {
    evaluatePaperEntryFill
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "fill-decision.js"
    )
  );
  const {
    evaluatePaperExitFill
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "exit-fill-decision.js"
    )
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const freshnessPolicy = {
    policyReference: "paper-fill-friction-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 1000
  };

  const frictionPolicy = {
    policyReference: "paper-friction-v1",
    entrySlippageBps: 100,
    exitSlippageBps: 200,
    fixedChargePerOrder: 10,
    turnoverChargeBps: 10,
    assumptions: [
      "Simulated execution costs only; not a broker or statutory fee schedule."
    ]
  };

  function requestFor(orderDraft = {}) {
    return preparePaperFollowForMarketData(
      createPaperFollowRequest({
        id: "paper-friction-request-001",
        userId: "user-001",
        opportunityVersionId: "opportunity-friction-001",
        orderDraft: {
          instrument,
          side: "buy",
          quantity: 10,
          orderType: "market",
          productType: "intraday",
          validity: "day",
          ...orderDraft
        },
        createdAt: "2026-10-04T09:15:00+05:30",
        expiresAt: "2026-10-04T15:30:00+05:30"
      }),
      "2026-10-04T09:15:30+05:30"
    );
  }

  function quoteFor(overrides = {}) {
    return validateMarketQuoteObservation({
      instrument,
      sourceReference: "fixture:nfo:friction:001",
      observedAt: "2026-10-04T09:16:00+05:30",
      receivedAt: "2026-10-04T09:16:00.100+05:30",
      lastPrice: 100,
      bid: 99.9,
      ask: 100,
      ...overrides
    });
  }

  function permitFor(
    quote = quoteFor(),
    evaluatedAt = "2026-10-04T09:16:00.200+05:30"
  ) {
    return requireFreshMarketQuote(
      quote,
      evaluatedAt,
      freshnessPolicy
    );
  }

  const entryPolicy = {
    methodologyVersion: "paper-entry-friction-v1",
    freshnessPolicy,
    executionFrictionPolicy: frictionPolicy
  };

  const entry = evaluatePaperEntryFill(
    requestFor(),
    permitFor(),
    entryPolicy
  );
  assert(
    entry.status === "filled" &&
      closeTo(entry.evidence.simulatedFillPrice, 101),
    "Entry buy must use the friction-adjusted simulated price."
  );
  assert(
    entry.evidence.executionFriction?.phase === "entry" &&
      entry.evidence.executionFriction.side === "buy" &&
      closeTo(
        entry.evidence.executionFriction.observedPrice,
        100
      ) &&
      closeTo(
        entry.evidence.executionFriction.configuredSlippageBps,
        100
      ) &&
      closeTo(
        entry.evidence.executionFriction.effectiveSlippageBps,
        100
      ) &&
      closeTo(
        entry.evidence.executionFriction.totalSimulatedCharges,
        11.01
      ),
    "Entry fill must retain structured friction and simulated charge evidence."
  );

  const cappedLimit = evaluatePaperEntryFill(
    requestFor({
      orderType: "limit",
      limitPrice: 100.5
    }),
    permitFor(),
    entryPolicy
  );
  assert(
    cappedLimit.status === "filled" &&
      closeTo(cappedLimit.evidence.simulatedFillPrice, 100.5) &&
      cappedLimit.evidence.executionFriction?.priceLimit === 100.5 &&
      closeTo(
        cappedLimit.evidence.executionFriction.effectiveSlippageBps,
        50
      ),
    "Adverse paper slippage must cap at a valid buy limit instead of violating it."
  );

  const legacyEntry = evaluatePaperEntryFill(
    requestFor(),
    permitFor(),
    {
      methodologyVersion: "paper-entry-legacy-v1",
      freshnessPolicy
    }
  );
  assert(
    legacyEntry.status === "filled" &&
      legacyEntry.evidence.simulatedFillPrice === 100 &&
      legacyEntry.evidence.executionFriction === undefined,
    "Callers without a friction policy must preserve legacy fill behavior."
  );

  const opened = openPaperPosition({
    id: "paper-friction-position-001",
    request: requestFor(),
    plan: createPaperTradePlan({
      opportunityVersionId: "opportunity-friction-001",
      direction: "long",
      quantity: 10,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    }),
    entryEvidence: entry.evidence
  });

  const exitPermit = permitFor(
    quoteFor({
      observedAt: "2026-10-04T09:30:00+05:30",
      receivedAt: "2026-10-04T09:30:00.100+05:30",
      lastPrice: 110,
      bid: 110,
      ask: 110.1
    }),
    "2026-10-04T09:30:00.200+05:30"
  );

  const exit = evaluatePaperExitFill(
    opened.position,
    exitPermit,
    "manual",
    {
      methodologyVersion: "paper-exit-friction-v1",
      freshnessPolicy,
      executionFrictionPolicy: frictionPolicy
    }
  );

  assert(
    exit.status === "filled" &&
      closeTo(exit.evidence.simulatedFillPrice, 107.8),
    "Long exit sell must apply adverse exit slippage below the observed bid."
  );
  assert(
    exit.evidence.executionFriction?.phase === "exit" &&
      exit.evidence.executionFriction.side === "sell" &&
      closeTo(
        exit.evidence.executionFriction.totalSimulatedCharges,
        11.078
      ),
    "Exit fill must retain structured friction and simulated charge evidence."
  );

  const closed = closePaperPosition({
    request: opened.request,
    position: opened.position,
    exitEvidence: exit.evidence,
    exitReason: "manual"
  });
  assert(
    closeTo(closed.position.realizedPnl, 68),
    "Gross realized P&L must reflect slippage-adjusted entry and exit prices."
  );

  assertTypeError(
    () =>
      createPaperFillEvidence({
        ...entry.evidence,
        executionFriction: {
          ...entry.evidence.executionFriction,
          totalSimulatedCharges: 999
        }
      }),
    /totalSimulatedCharges does not match/
  );

  assertTypeError(
    () =>
      createPaperFillEvidence({
        ...entry.evidence,
        executionFriction: {
          ...entry.evidence.executionFriction,
          simulatedPrice: 102
        }
      }),
    /must match simulatedFillPrice/
  );

  console.log(
    "Paper fill friction integration tests passed: optional friction preserves legacy behavior, adverse slippage is applied to entry/exit fills, limit fills are capped, structured cost evidence is revalidated, and gross P&L reflects adjusted fill prices without subtracting charges twice."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
