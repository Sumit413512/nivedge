import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-option-strategy-"));

try {
  const tsc = process.env.NIVEDGE_TEST_TSC ??
    resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compiled = spawnSync(tsc, [
    "src/modules/options/option-strategy.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--skipLibCheck",
    "--strict",
    "--lib", "ES2022,DOM",
    "--ignoreConfig"
  ], { encoding: "utf8", shell: process.platform === "win32" });

  assert.equal(
    compiled.status,
    0,
    "Option strategy compilation failed.\n" +
      (compiled.stdout ?? "") + "\n" + (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const strategy = require(join(temp, "modules/options/option-strategy.js"));

  const longCall = strategy.analyzeOptionStrategy([
    { action: "buy", side: "call", strike: 100, premium: 10, quantity: 1 }
  ]);
  assert.equal(longCall.netPremium, -10);
  assert.equal(longCall.maxProfitUnbounded, true);
  assert.equal(longCall.maxProfit, null);
  assert.equal(longCall.maxLossUnbounded, false);
  assert.equal(longCall.maxLoss, 10);
  assert.deepEqual(longCall.breakEvens, [110]);
  assert.equal(strategy.calculateOptionStrategyPayoff(longCall.legs, 80), -10);
  assert.equal(strategy.calculateOptionStrategyPayoff(longCall.legs, 120), 10);

  const bullCallSpread = strategy.analyzeOptionStrategy([
    { action: "buy", side: "call", strike: 100, premium: 10, quantity: 1 },
    { action: "sell", side: "call", strike: 120, premium: 4, quantity: 1 }
  ]);
  assert.equal(bullCallSpread.netPremium, -6);
  assert.equal(bullCallSpread.maxProfitUnbounded, false);
  assert.equal(bullCallSpread.maxLossUnbounded, false);
  assert.equal(bullCallSpread.maxProfit, 14);
  assert.equal(bullCallSpread.maxLoss, 6);
  assert.deepEqual(bullCallSpread.breakEvens, [106]);
  assert.equal(strategy.calculateOptionStrategyPayoff(bullCallSpread.legs, 90), -6);
  assert.equal(strategy.calculateOptionStrategyPayoff(bullCallSpread.legs, 130), 14);

  const shortStraddle = strategy.analyzeOptionStrategy([
    { action: "sell", side: "call", strike: 100, premium: 8, quantity: 1 },
    { action: "sell", side: "put", strike: 100, premium: 7, quantity: 1 }
  ]);
  assert.equal(shortStraddle.netPremium, 15);
  assert.equal(shortStraddle.maxProfitUnbounded, false);
  assert.equal(shortStraddle.maxProfit, 15);
  assert.equal(shortStraddle.maxLossUnbounded, true);
  assert.equal(shortStraddle.maxLoss, null);
  assert.deepEqual(shortStraddle.breakEvens, [85, 115]);

  const ironCondor = strategy.analyzeOptionStrategy([
    { action: "buy", side: "put", strike: 80, premium: 1, quantity: 1 },
    { action: "sell", side: "put", strike: 90, premium: 3, quantity: 1 },
    { action: "sell", side: "call", strike: 110, premium: 3, quantity: 1 },
    { action: "buy", side: "call", strike: 120, premium: 1, quantity: 1 }
  ]);
  assert.equal(ironCondor.netPremium, 4);
  assert.equal(ironCondor.maxProfit, 4);
  assert.equal(ironCondor.maxLoss, 6);
  assert.equal(ironCondor.maxProfitUnbounded, false);
  assert.equal(ironCondor.maxLossUnbounded, false);
  assert.deepEqual(ironCondor.breakEvens, [86, 114]);

  assert.throws(
    () => strategy.analyzeOptionStrategy([]),
    /between 1 and 8 legs/
  );
  assert.throws(
    () => strategy.analyzeOptionStrategy([
      { action: "hold", side: "call", strike: 100, premium: 10, quantity: 1 }
    ]),
    /action must be buy or sell/
  );
  assert.throws(
    () => strategy.analyzeOptionStrategy([
      { action: "buy", side: "call", strike: 0, premium: 10, quantity: 1 }
    ]),
    /strike must be a finite number greater than zero/
  );
  assert.throws(
    () => strategy.analyzeOptionStrategy([
      { action: "buy", side: "call", strike: 100, premium: -1, quantity: 1 }
    ]),
    /premium must be a finite number greater than or equal to zero/
  );
  assert.throws(
    () => strategy.analyzeOptionStrategy([
      { action: "buy", side: "call", strike: 100, premium: 10, quantity: 1.5 }
    ]),
    /quantity must be a positive safe integer/
  );

  console.log(
    "Option strategy tests passed: debit/credit, bounded and unbounded payoff, break-evens, vertical spread, straddle, condor and invalid-leg rejection verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
