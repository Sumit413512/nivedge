import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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

  const page = readFileSync("src/app/strategies/page.tsx", "utf8");
  const lab = readFileSync("src/app/strategies/strategy-lab.tsx", "utf8");
  const labStyles = readFileSync("src/app/strategies/strategy-lab.module.css", "utf8");
  const options = readFileSync("src/app/options/options-workspace.tsx", "utf8");
  const command = readFileSync("src/components/global-command-dialog.tsx", "utf8");
  const pkg = readFileSync("package.json", "utf8");
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");

  assert.ok(page.includes("StrategyLab") && page.includes("readUnderlying") && page.includes("readExpiry"),
    "Strategy route must validate and carry supported option context.");
  for (const required of [
    "MANUAL INPUTS · PAPER ANALYSIS ONLY",
    "Build the structure before you risk the capital.",
    "Bull Call Spread",
    "Long Straddle",
    "Iron Condor",
    "Max profit",
    "Max loss",
    "Break-even",
    "Expiry payoff curve",
    "Strategy analysis is not basket execution."
  ]) {
    assert.ok(lab.includes(required), `Strategy Lab is missing: ${required}`);
  }
  assert.ok(lab.includes("calculateOptionStrategyPayoff(parsedLegs, underlyingPrice)"),
    "Payoff visualization must reuse the shared strategy engine instead of duplicating payoff math.");
  assert.ok(
    lab.includes("indianOptionsUnderlyings.map") &&
      lab.includes('instrumentHref("/strategies", item)') &&
      !lab.includes('instrumentHref("/strategies", item, expiry)') &&
      !lab.includes('instrumentHref("/strategies", item, expiry, "", centerStrike)'),
    "Underlying switching must use the supported catalogue and reset expiry/strike context across underlyings."
  );
  assert.ok(
    labStyles.includes("@media(prefers-color-scheme:dark)") &&
      labStyles.includes("@media(max-width:760px)") &&
      labStyles.includes(":focus-visible") &&
      labStyles.includes("prefers-reduced-motion"),
    "Strategy Lab must preserve dark mode, responsive layout, keyboard focus and reduced-motion support."
  );
  assert.ok(options.includes('instrumentHref("/strategies"') && options.includes("Open Strategy Lab"),
    "Option Chain must hand selected context into the Strategy Lab.");
  assert.ok(command.includes('href: "/strategies"') && command.includes("Strategy Lab"),
    "Global command must expose the Strategy Lab.");
  for (const forbidden of ["submitOrder(", "placeOrder(", "createClient(", "supabase.", "service_role", "Math.random(", "fetch("]) {
    assert.ok(!lab.includes(forbidden), `Strategy Lab must not activate external execution/data behavior: ${forbidden}`);
  }
  assert.ok(pkg.includes('"test:option-strategy": "node scripts/test-option-strategy.mjs"') && pkg.includes("npm run test:option-strategy"),
    "Option strategy regression must be part of npm verify.");
  assert.ok(ci.includes("npm run test:option-strategy"),
    "CI must execute the option strategy regression explicitly.");

  console.log(
    "Option strategy tests passed: debit/credit, bounded and unbounded payoff, break-evens, vertical spread, straddle, condor and invalid-leg rejection verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
