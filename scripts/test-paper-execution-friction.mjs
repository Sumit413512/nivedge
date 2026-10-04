import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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
  join(tmpdir(), "nivedge-paper-execution-friction-")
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
      "src/modules/paper-trading/execution-friction.ts",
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
    `Paper execution friction compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperExecutionFrictionPolicy,
    calculatePaperExecutionFriction
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "execution-friction.js"
    )
  );

  const policy = createPaperExecutionFrictionPolicy({
    policyReference: "paper-friction-v1",
    entrySlippageBps: 25,
    exitSlippageBps: 50,
    fixedChargePerOrder: 20,
    turnoverChargeBps: 5,
    assumptions: [
      "Simulated charges only; not a broker fee schedule.",
      "Simulated charges only; not a broker fee schedule.",
      "No statutory charge claim is implied."
    ]
  });

  assert(
    Object.isFrozen(policy),
    "Validated paper friction policy should be immutable."
  );
  assert(
    policy.assumptions.length === 2,
    "Policy assumptions should be normalized and deduplicated."
  );

  const entryBuy = calculatePaperExecutionFriction(
    {
      phase: "entry",
      side: "buy",
      quantity: 50,
      observedPrice: 100
    },
    policy
  );

  assert(
    closeTo(entryBuy.simulatedPrice, 100.25),
    "Buy entry must apply adverse slippage above observed price."
  );
  assert(
    closeTo(entryBuy.turnover, 5012.5) &&
      closeTo(entryBuy.slippageCost, 12.5) &&
      entryBuy.turnoverChargeBps === 5 &&
      closeTo(entryBuy.turnoverCharge, 2.50625) &&
      closeTo(entryBuy.totalCharges, 22.50625) &&
      closeTo(entryBuy.totalFriction, 35.00625),
    "Entry friction calculations must remain deterministic."
  );

  const cappedBuy = calculatePaperExecutionFriction(
    {
      phase: "entry",
      side: "buy",
      quantity: 50,
      observedPrice: 100,
      priceLimit: 100.1
    },
    policy
  );
  assert(
    cappedBuy.simulatedPrice === 100.1 &&
      cappedBuy.priceLimit === 100.1 &&
      closeTo(cappedBuy.effectiveSlippageBps, 10),
    "Adverse buy slippage must cap at the supplied limit and record effective slippage."
  );

  const exitSell = calculatePaperExecutionFriction(
    {
      phase: "exit",
      side: "sell",
      quantity: 50,
      observedPrice: 110
    },
    policy
  );

  assert(
    closeTo(exitSell.simulatedPrice, 109.45),
    "Sell exit must apply adverse slippage below observed price."
  );
  assert(
    closeTo(exitSell.turnover, 5472.5) &&
      closeTo(exitSell.slippageCost, 27.5) &&
      closeTo(exitSell.turnoverCharge, 2.73625) &&
      closeTo(exitSell.totalCharges, 22.73625) &&
      closeTo(exitSell.totalFriction, 50.23625),
    "Exit friction calculations must remain deterministic."
  );

  const shortEntrySell = calculatePaperExecutionFriction(
    {
      phase: "entry",
      side: "sell",
      quantity: 25,
      observedPrice: 200
    },
    policy
  );
  assert(
    closeTo(shortEntrySell.simulatedPrice, 199.5),
    "Short-entry sell must receive adverse downward slippage."
  );

  const shortExitBuy = calculatePaperExecutionFriction(
    {
      phase: "exit",
      side: "buy",
      quantity: 25,
      observedPrice: 180
    },
    policy
  );
  assert(
    closeTo(shortExitBuy.simulatedPrice, 180.9),
    "Short-exit buy must receive adverse upward slippage."
  );

  const zeroPolicy = createPaperExecutionFrictionPolicy({
    policyReference: "paper-friction-zero-v1",
    entrySlippageBps: 0,
    exitSlippageBps: 0,
    fixedChargePerOrder: 0,
    turnoverChargeBps: 0,
    assumptions: ["Zero-friction test policy."]
  });
  const zero = calculatePaperExecutionFriction(
    {
      phase: "entry",
      side: "buy",
      quantity: 1,
      observedPrice: 123.45
    },
    zeroPolicy
  );
  assert(
    zero.simulatedPrice === 123.45 &&
      zero.slippageCost === 0 &&
      zero.totalCharges === 0 &&
      zero.totalFriction === 0,
    "Zero-friction policy must preserve the observed price exactly."
  );

  assertTypeError(
    () =>
      createPaperExecutionFrictionPolicy({
        ...policy,
        entrySlippageBps: -1
      }),
    /entrySlippageBps/
  );
  assertTypeError(
    () =>
      createPaperExecutionFrictionPolicy({
        ...policy,
        exitSlippageBps: 10_000
      }),
    /less than 10000/
  );
  assertTypeError(
    () =>
      createPaperExecutionFrictionPolicy({
        ...policy,
        fixedChargePerOrder: -0.01
      }),
    /fixedChargePerOrder/
  );
  assertTypeError(
    () =>
      createPaperExecutionFrictionPolicy({
        ...policy,
        assumptions: []
      }),
    /at least one/
  );
  assertTypeError(
    () =>
      calculatePaperExecutionFriction(
        {
          phase: "entry",
          side: "buy",
          quantity: 1.5,
          observedPrice: 100
        },
        policy
      ),
    /positive safe integer/
  );
  assertTypeError(
    () =>
      calculatePaperExecutionFriction(
        {
          phase: "entry",
          side: "buy",
          quantity: 1,
          observedPrice: 101,
          priceLimit: 100
        },
        policy
      ),
    /does not satisfy/
  );
  assertTypeError(
    () =>
      calculatePaperExecutionFriction(
        {
          phase: "entry",
          side: "buy",
          quantity: 1,
          observedPrice: 0
        },
        policy
      ),
    /observedPrice/
  );

  const source = readFileSync(
    "src/modules/paper-trading/execution-friction.ts",
    "utf8"
  );
  for (const forbidden of [
    "fetch(",
    "compareAndSet(",
    "findByRequestId(",
    "readQuote(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "Date.now",
    "Math.random",
    "setTimeout(",
    "setInterval("
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper execution friction policy must remain pure: ${forbidden}`
    );
  }

  console.log(
    "Paper execution friction tests passed: configurable adverse slippage, explicit simulated charges, long/short entry/exit behavior, zero-policy behavior, validation and side-effect isolation verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
