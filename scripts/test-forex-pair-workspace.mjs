import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-forex-pair-"));

try {
  const config = join(temp, "tsconfig.json");
  writeFileSync(config, JSON.stringify({
    extends: resolve("tsconfig.json"),
    compilerOptions: {
      noEmit: false,
      incremental: false,
      module: "Node16",
      moduleResolution: "Node16",
      rootDir: resolve("."),
      outDir: temp,
      types: ["node"],
      typeRoots: [resolve("node_modules/@types")]
    },
    files: [resolve("src/modules/market-data/fx-pair-reference.ts")],
    include: [],
    exclude: []
  }, null, 2));

  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, ["-p", config], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  assert.equal(
    compiled.status,
    0,
    "Forex pair module compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const fx = require(join(temp, "src/modules/market-data/fx-pair-reference.js"));

  const date = "2026-12-01";
  const snapshot = {
    status: "available",
    rows: [
      { currency: "INR", date, rate: 100 },
      { currency: "USD", date, rate: 1.1 },
      { currency: "GBP", date, rate: 0.85 },
      { currency: "JPY", date, rate: 170 },
      { currency: "CHF", date, rate: 0.95 },
      { currency: "AUD", date, rate: 1.65 },
      { currency: "CAD", date, rate: 1.5 },
      { currency: "SGD", date, rate: 1.45 }
    ]
  };

  assert.equal(fx.readFxPairCode("usdinr"), "USDINR");
  assert.equal(fx.readFxPairCode(" USDJPY "), "USDJPY");
  assert.equal(fx.readFxPairCode("EURXXX"), null);

  const usdInr = fx.deriveFxPairReference(snapshot, "USDINR");
  assert.ok(usdInr);
  assert.ok(Math.abs(usdInr.rate - (100 / 1.1)) < 1e-10);
  assert.equal(usdInr.date, date);
  assert.equal(usdInr.pair.pipSize, 0.0001);

  const eurUsd = fx.deriveFxPairReference(snapshot, "EURUSD");
  assert.ok(eurUsd);
  assert.equal(eurUsd.rate, 1.1);

  const gbpUsd = fx.deriveFxPairReference(snapshot, "GBPUSD");
  assert.ok(gbpUsd);
  assert.ok(Math.abs(gbpUsd.rate - (1.1 / 0.85)) < 1e-10);

  const usdJpy = fx.deriveFxPairReference(snapshot, "USDJPY");
  assert.ok(usdJpy);
  assert.ok(Math.abs(usdJpy.rate - (170 / 1.1)) < 1e-10);
  assert.equal(usdJpy.pair.pipSize, 0.01);

  assert.equal(fx.deriveInrPerCurrency(snapshot, "INR", date), 1);
  assert.equal(fx.deriveInrPerCurrency(snapshot, "EUR", date), 100);
  assert.ok(
    Math.abs(fx.deriveInrPerCurrency(snapshot, "USD", date) - (100 / 1.1)) < 1e-10
  );

  const mismatched = {
    ...snapshot,
    rows: snapshot.rows.map((row) =>
      row.currency === "USD"
        ? { ...row, date: "2026-11-30" }
        : row
    )
  };
  assert.equal(
    fx.deriveFxPairReference(mismatched, "USDINR"),
    null,
    "Crosses must never combine different ECB publication dates."
  );
  assert.equal(
    fx.deriveInrPerCurrency(mismatched, "USD", date),
    null,
    "INR conversion must fail closed on a date mismatch."
  );

  const risk = fx.calculateFxPaperRisk({
    pair: fx.fxPairDefinition("USDINR"),
    units: 10000,
    stopPips: 20,
    targetPips: 40,
    estimatedSpreadPips: 2
  });
  assert.equal(risk.pipValueQuote, 1);
  assert.equal(risk.spreadCostQuote, 2);
  assert.equal(risk.stopRiskQuote, 22);
  assert.equal(risk.targetRewardQuote, 38);
  assert.ok(Math.abs(risk.rewardRiskRatio - (38 / 22)) < 1e-12);

  const jpyRisk = fx.calculateFxPaperRisk({
    pair: fx.fxPairDefinition("USDJPY"),
    units: 10000,
    stopPips: 10,
    targetPips: 20,
    estimatedSpreadPips: 1
  });
  assert.equal(jpyRisk.pipValueQuote, 100);
  assert.equal(jpyRisk.stopRiskQuote, 1100);
  assert.equal(jpyRisk.targetRewardQuote, 1900);

  for (const invalid of [
    { units: 0, stopPips: 10, targetPips: 20, estimatedSpreadPips: 1 },
    { units: 1000, stopPips: 0, targetPips: 20, estimatedSpreadPips: 1 },
    { units: 1000, stopPips: 10, targetPips: 0, estimatedSpreadPips: 1 },
    { units: 1000, stopPips: 10, targetPips: 20, estimatedSpreadPips: -1 }
  ]) {
    assert.throws(() => fx.calculateFxPaperRisk({
      pair: fx.fxPairDefinition("EURUSD"),
      ...invalid
    }), /must be a finite number/);
  }

  const page = readFileSync("src/app/markets/fx/page.tsx", "utf8");
  const planner = readFileSync("src/app/markets/fx/fx-risk-planner.tsx", "utf8");
  const pageStyles = readFileSync("src/app/markets/fx/fx.module.css", "utf8");
  const plannerStyles = readFileSync("src/app/markets/fx/fx-risk-planner.module.css", "utf8");
  const command = readFileSync("src/components/global-command-dialog.tsx", "utf8");
  const marketNav = readFileSync("src/components/market/market-mode-nav.tsx", "utf8");
  const browser = readFileSync("scripts/product-rehearsal/test-browser.mjs", "utf8");
  const pkg = readFileSync("package.json", "utf8");
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");

  for (const required of [
    "Forex pair workspace",
    "deriveFxPairReference",
    "Reference timing is not a trading-session clock.",
    "Executable spread",
    "Exchange / broker tick",
    "Economic events",
    "Reference analysis is not an FX order ticket.",
    "ECB reference-rate source"
  ]) {
    assert.ok(page.includes(required), `Forex workspace is missing: ${required}`);
  }

  for (const required of [
    "User-entered spread",
    "Calculate paper risk",
    "Pip value",
    "Stop risk after spread",
    "Target reward after spread",
    "Reference conversion only"
  ]) {
    assert.ok(planner.includes(required), `Forex paper planner is missing: ${required}`);
  }

  for (const forbidden of [
    "fetch(",
    "submitOrder(",
    "placeOrder(",
    "createClient(",
    "supabase.",
    "service_role",
    "Math.random(",
    "setInterval("
  ]) {
    assert.ok(
      !planner.includes(forbidden),
      `Forex client planner must not activate provider/execution/background behavior: ${forbidden}`
    );
  }

  assert.ok(
    command.includes('{ label: "Forex"') &&
      marketNav.includes('{ id: "fx", href: "/markets/fx", label: "Forex" }'),
    "Forex must be discoverable as a first-class market workspace."
  );

  assert.ok(
    pageStyles.includes("@media(max-width:900px)") &&
      plannerStyles.includes("@media(max-width:840px)") &&
      plannerStyles.includes(":focus-visible") &&
      plannerStyles.includes("prefers-reduced-motion"),
    "Forex workspace must preserve responsive, keyboard-focus and reduced-motion behavior."
  );

  assert.ok(
    browser.includes('/markets/fx?pair=USDINR') &&
      browser.includes("after-forex.png") &&
      browser.includes("after-mobile-forex.png"),
    "Product browser rehearsal must retain desktop and mobile Forex coverage."
  );

  assert.ok(
    pkg.includes('"test:forex-pair-workspace": "node scripts/test-forex-pair-workspace.mjs"') &&
      pkg.includes("npm run test:forex-pair-workspace"),
    "Forex pair regression must be part of npm verify."
  );
  assert.ok(
    ci.includes("npm run test:forex-pair-workspace"),
    "CI must execute the Forex pair regression explicitly."
  );

  console.log(
    "Forex pair tests passed: same-date cross math, pip conventions, INR conversion, spread-adjusted paper risk, date mismatch rejection and UI/execution boundaries verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
