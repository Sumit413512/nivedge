import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-performance-budget-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, [
    "src/modules/market-data/external-data-policy.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--types", "node",
    "--typeRoots", resolve("node_modules/@types"),
    "--skipLibCheck",
    "--strict",
    "--ignoreConfig"
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });

  assert.equal(
    compiled.status,
    0,
    "External market-data policy compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const policy = require(
    join(temp, "modules/market-data/external-data-policy.js")
  );

  assert.equal(policy.isExternalMarketDataDisabled({}), false);
  assert.equal(
    policy.isExternalMarketDataDisabled({
      NEXT_PUBLIC_APP_ENV: "nivedge-product-rehearsal"
    }),
    true
  );
  assert.equal(
    policy.isExternalMarketDataDisabled({
      NIVEDGE_EXTERNAL_MARKET_DATA_DISABLED: "true"
    }),
    true
  );
  assert.equal(
    policy.isExternalMarketDataDisabled({
      NIVEDGE_EXTERNAL_MARKET_DATA_DISABLED: "false"
    }),
    false
  );
  assert.equal(
    policy.isExternalMarketDataDisabled({
      NIVEDGE_EXTERNAL_MARKET_DATA_DISABLED: "TRUE"
    }),
    false,
    "Only the exact reviewed server-only flag may disable public market reads."
  );

  const spot = readFileSync(
    "src/modules/market-data/crypto-market.ts",
    "utf8"
  );
  const perpetual = readFileSync(
    "src/modules/market-data/crypto-perpetual.ts",
    "utf8"
  );
  const fx = readFileSync(
    "src/modules/market-data/fx-reference.ts",
    "utf8"
  );
  const smoke = readFileSync("scripts/smoke-performance.mjs", "utf8");
  const browserSmoke = readFileSync("scripts/smoke-browser-performance.mjs", "utf8");
  const webVitalsDoc = readFileSync(
    "docs/04-architecture/65_LOCAL_BROWSER_WEB_VITALS_REGRESSION_V0_1.md",
    "utf8"
  );
  const pkg = readFileSync("package.json", "utf8");
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");

  for (const [name, source] of [
    ["Kraken spot", spot],
    ["Kraken perpetual", perpetual],
    ["ECB FX", fx]
  ]) {
    assert.ok(
      source.includes("isExternalMarketDataDisabled()"),
      `${name} adapter must consume the shared deterministic external-data policy.`
    );
    assert.ok(
      !source.includes(
        'process.env.NEXT_PUBLIC_APP_ENV === "nivedge-product-rehearsal"'
      ),
      `${name} adapter must not retain a second rehearsal-only transport gate.`
    );
  }

  for (const route of [
    '"/healthz"',
    '"/"',
    '"/markets"',
    '"/markets/overview"',
    '"/markets/equities"',
    '"/markets/crypto"',
    '"/markets/fx"',
    '"/watchlist"',
    '"/options"',
    '"/research"',
    '"/trader"',
    '"/brokers"'
  ]) {
    assert.ok(
      smoke.includes(route),
      `Performance smoke is missing critical route ${route}.`
    );
  }

  for (const required of [
    'NIVEDGE_EXTERNAL_MARKET_DATA_DISABLED: "true"',
    "const overallP95BudgetMs = 750;",
    "const perRouteP95BudgetMs = 1_000;",
    "const perRequestBudgetMs = 2_500;",
    "const maxResponseBytes = 750_000;",
    "nivedge-local-production-performance-smoke-v2",
    "maxResponseBytes",
    "browser Core Web Vitals"
  ]) {
    assert.ok(
      smoke.includes(required),
      `Performance smoke is missing required budget/boundary: ${required}`
    );
  }

  for (const required of [
    "scriptTransferBytes: 185_000",
    "largestContentfulPaintMs: 2_500",
    "cumulativeLayoutShift: 0.1",
    'type: "largest-contentful-paint"',
    'type: "layout-shift"',
    "!entry.hadRecentInput",
    "Chromium did not expose the required LCP/CLS performance observers.",
    "largestContentfulPaintMs !== null",
    "nivedge-local-production-browser-performance-v2"
  ]) {
    assert.ok(
      browserSmoke.includes(required),
      `Browser performance smoke is missing Web Vitals regression boundary: ${required}`
    );
  }

  assert.ok(
    webVitalsDoc.includes("does **not** claim INP") &&
      webVitalsDoc.includes("production p75 Core Web Vitals") &&
      webVitalsDoc.includes("LCP <= 2,500 ms") &&
      webVitalsDoc.includes("CLS <= 0.1"),
    "Web Vitals regression documentation must keep synthetic-vs-production evidence explicit."
  );

  assert.ok(
    pkg.includes(
      '"test:performance-budget": "node scripts/test-performance-budget.mjs"'
    ) &&
      pkg.includes("npm run test:performance-budget"),
    "Performance budget source contract must be part of npm verify."
  );

  assert.ok(
    ci.includes("npm run test:performance-budget") &&
      ci.includes("npm run smoke:performance") &&
      ci.includes("npm run smoke:browser-performance") &&
      ci.indexOf("npm run smoke:performance") > ci.indexOf("npm run build") &&
      ci.indexOf("npm run smoke:browser-performance") > ci.indexOf("npm run build"),
    "CI must validate the performance contract and run local-production HTTP/browser smokes after the production build."
  );

  console.log(
    "Performance budget tests passed: deterministic external-data policy, critical-route coverage, LCP/CLS browser regression budgets, tight latency/response budgets and CI ordering verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
