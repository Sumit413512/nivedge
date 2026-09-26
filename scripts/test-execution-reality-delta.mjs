import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-erd-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/execution-reality-delta.ts",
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
    `Execution Reality Delta test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    computeExecutionRealityDelta,
    executionRealityDeltaCalculationVersion
  } = require(join(tempDir, "execution-reality-delta.js"));

  const buy = computeExecutionRealityDelta({
    side: "buy",
    referencePrice: 100,
    referenceAt: "2026-09-04T09:15:00.000Z",
    submittedAt: "2026-09-04T09:15:01.000Z",
    acknowledgedAt: "2026-09-04T09:15:01.250Z",
    firstFillAt: "2026-09-04T09:15:02.000Z",
    intendedQuantity: 10,
    filledQuantity: 8,
    weightedAverageFillPrice: 100.2,
    modeledCost: 4,
    realizedCost: 5.5
  });
  assert(buy.calculationVersion === executionRealityDeltaCalculationVersion, "Calculation version missing.");
  assert(buy.referenceToSubmitMs === 1000, "reference→submit latency mismatch.");
  assert(buy.submitToAcknowledgeMs === 250, "submit→ack latency mismatch.");
  assert(buy.acknowledgeToFirstFillMs === 750, "ack→fill latency mismatch.");
  assert(buy.fillRatio === 0.8 && buy.quantityDelta === -2, "Fill ratio/quantity delta mismatch.");
  assert(Math.abs(buy.adverseSlippageBps - 20) < 1e-9, "Buy adverse slippage basis points mismatch.");
  assert(Math.abs(buy.costDelta - 1.5) < 1e-9, "Cost delta mismatch.");

  const sellImprovement = computeExecutionRealityDelta({
    side: "sell",
    referencePrice: 200,
    referenceAt: "2026-09-04T09:15:00.000Z",
    submittedAt: "2026-09-04T09:15:00.100Z",
    intendedQuantity: 5,
    filledQuantity: 5,
    weightedAverageFillPrice: 200.4
  });
  assert(
    sellImprovement.adverseSlippageBps < 0,
    "Price improvement on a sell should be negative adverse slippage."
  );
  assert(
    sellImprovement.submitToAcknowledgeMs === null &&
      sellImprovement.acknowledgeToFirstFillMs === null,
    "Missing timestamps must remain null, not inferred."
  );

  let invalidRejected = false;
  try {
    computeExecutionRealityDelta({
      side: "buy",
      referencePrice: 100,
      referenceAt: "2026-09-04T09:15:00Z",
      submittedAt: "2026-09-04T09:14:59Z",
      intendedQuantity: 1,
      filledQuantity: 0
    });
  } catch {
    invalidRejected = true;
  }
  assert(invalidRejected, "Negative time ordering must fail closed.");

  console.log(
    "Execution Reality Delta tests passed: latency, fill, slippage, cost and missing-evidence behavior verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
