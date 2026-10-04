import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function closeTo(actual, expected, tolerance = 1e-9) {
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
  join(tmpdir(), "nivedge-paper-accounting-")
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
      "src/modules/paper-trading/accounting.ts",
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
    `Paper accounting compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    createPaperTradePlan,
    openPaperPosition,
    closePaperPosition
  } = require(join(tempDir, "domain", "paper-trading.js"));
  const {
    calculateOpenPaperPositionAccounting,
    calculateClosedPaperPositionAccounting,
    paperFillSimulatedCharges
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "accounting.js"
    )
  );

  const request = preparePaperFollowForMarketData(
    createPaperFollowRequest({
      id: "paper-accounting-001",
      userId: "user-001",
      opportunityVersionId: "opportunity-accounting-001",
      orderDraft: {
        instrument: {
          market: "NFO",
          symbol: "NIFTY26OCT22000CE",
          instrumentId: "NFO:NIFTY26OCT22000CE"
        },
        side: "buy",
        quantity: 10,
        orderType: "market",
        productType: "intraday",
        validity: "day"
      },
      createdAt: "2026-10-04T09:15:00+05:30",
      expiresAt: "2026-10-04T15:30:00+05:30"
    }),
    "2026-10-04T09:15:30+05:30"
  );

  const entryEvidence = createPaperFillEvidence({
    paperFollowRequestId: request.id,
    executionMode: "paper",
    methodologyVersion: "paper-entry-friction-v1",
    marketDataSourceReference: "fixture:entry",
    referenceTimestamp: "2026-10-04T09:16:00+05:30",
    simulatedFillTimestamp: "2026-10-04T09:16:00.200+05:30",
    simulatedFillPrice: 101,
    quantity: 10,
    assumptions: ["Fixture entry."],
    executionFriction: {
      policyReference: "paper-friction-v1",
      phase: "entry",
      side: "buy",
      observedPrice: 100,
      configuredSlippageBps: 100,
      effectiveSlippageBps: 100,
      simulatedPrice: 101,
      turnover: 1010,
      slippageCost: 10,
      fixedSimulatedCharge: 10,
      turnoverChargeBps: 10,
      turnoverSimulatedCharge: 1.01,
      totalSimulatedCharges: 11.01,
      totalExecutionFriction: 21.01,
      assumptions: ["Simulated costs only."]
    }
  });

  const opened = openPaperPosition({
    id: "paper-accounting-position-001",
    request,
    plan: createPaperTradePlan({
      opportunityVersionId: request.opportunityVersionId,
      direction: "long",
      quantity: 10,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    }),
    entryEvidence
  });

  const openAccounting =
    calculateOpenPaperPositionAccounting(
      opened.position,
      105
    );

  assert(
    closeTo(openAccounting.grossUnrealizedPnl, 40),
    "Open accounting must calculate gross mark-to-market from the simulated entry fill."
  );
  assert(
    closeTo(openAccounting.entrySimulatedCharges, 11.01),
    "Open accounting must expose known entry simulated charges."
  );
  assert(
    closeTo(openAccounting.netPnlToDate, 28.99),
    "Open net P&L to date must subtract only incurred entry charges."
  );

  const exitEvidence = createPaperFillEvidence({
    paperFollowRequestId: request.id,
    executionMode: "paper",
    methodologyVersion: "paper-exit-friction-v1",
    marketDataSourceReference: "fixture:exit",
    referenceTimestamp: "2026-10-04T09:30:00+05:30",
    simulatedFillTimestamp: "2026-10-04T09:30:00.200+05:30",
    simulatedFillPrice: 107.8,
    quantity: 10,
    assumptions: ["Fixture exit."],
    executionFriction: {
      policyReference: "paper-friction-v1",
      phase: "exit",
      side: "sell",
      observedPrice: 110,
      configuredSlippageBps: 200,
      effectiveSlippageBps: 200,
      simulatedPrice: 107.8,
      turnover: 1078,
      slippageCost: 22,
      fixedSimulatedCharge: 10,
      turnoverChargeBps: 10,
      turnoverSimulatedCharge: 1.078,
      totalSimulatedCharges: 11.078,
      totalExecutionFriction: 33.078,
      assumptions: ["Simulated costs only."]
    }
  });

  const closed = closePaperPosition({
    request: opened.request,
    position: opened.position,
    exitEvidence,
    exitReason: "manual"
  });

  const closedAccounting =
    calculateClosedPaperPositionAccounting(
      closed.position
    );

  assert(
    closeTo(closedAccounting.grossRealizedPnl, 68),
    "Closed gross P&L must already reflect slippage-adjusted fill prices."
  );
  assert(
    closeTo(closedAccounting.entrySimulatedCharges, 11.01) &&
      closeTo(closedAccounting.exitSimulatedCharges, 11.078) &&
      closeTo(closedAccounting.totalSimulatedCharges, 22.088),
    "Closed accounting must sum entry and exit simulated charges."
  );
  assert(
    closeTo(closedAccounting.netRealizedPnl, 45.912),
    "Net realized P&L must subtract simulated charges exactly once."
  );
  assert(
    !closeTo(
      closedAccounting.netRealizedPnl,
      68 - 21.01 - 33.078
    ),
    "Net realized P&L must not subtract totalExecutionFriction because slippage is already in fill prices."
  );

  const legacyEntry = createPaperFillEvidence({
    paperFollowRequestId: "legacy-paper-accounting",
    executionMode: "paper",
    methodologyVersion: "legacy-entry",
    marketDataSourceReference: "fixture:legacy",
    referenceTimestamp: "2026-10-04T10:00:00+05:30",
    simulatedFillTimestamp: "2026-10-04T10:00:00+05:30",
    simulatedFillPrice: 50,
    quantity: 1,
    assumptions: ["Legacy no-friction fill."]
  });
  assert(
    paperFillSimulatedCharges(legacyEntry) === 0,
    "Legacy fill without friction evidence must have zero simulated charges."
  );

  assertTypeError(
    () =>
      calculateClosedPaperPositionAccounting(
        opened.position
      ),
    /requires a closed paper position/
  );

  assertTypeError(
    () =>
      calculateOpenPaperPositionAccounting(
        closed.position,
        108
      ),
    /requires an open paper position/
  );

  assertTypeError(
    () =>
      paperFillSimulatedCharges({
        ...entryEvidence,
        executionFriction: {
          ...entryEvidence.executionFriction,
          totalSimulatedCharges: 999
        }
      }),
    /totalSimulatedCharges does not match/
  );

  console.log(
    "Paper accounting tests passed: gross P&L, entry/exit simulated charges, net P&L to date, net realized P&L, legacy zero-charge compatibility and no double-counted slippage verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
