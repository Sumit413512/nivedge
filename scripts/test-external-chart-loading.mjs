import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-chart-policy-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, [
    "src/modules/market-data/external-chart-policy.ts",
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
    "External chart policy compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const { decideExternalChartLoad } = require(
    join(temp, "modules/market-data/external-chart-policy.js")
  );

  assert.equal(
    decideExternalChartLoad({
      isolatedRehearsal: true,
      saveData: false,
      nearViewport: true,
      userRequested: true
    }),
    "blocked_rehearsal",
    "Isolated rehearsal must remain the highest-priority external-widget block."
  );

  assert.equal(
    decideExternalChartLoad({
      isolatedRehearsal: false,
      saveData: true,
      nearViewport: true,
      userRequested: false
    }),
    "deferred_save_data"
  );

  assert.equal(
    decideExternalChartLoad({
      isolatedRehearsal: false,
      saveData: false,
      nearViewport: false,
      userRequested: false
    }),
    "waiting_for_viewport"
  );

  assert.equal(
    decideExternalChartLoad({
      isolatedRehearsal: false,
      saveData: false,
      nearViewport: true,
      userRequested: false
    }),
    "load"
  );

  assert.equal(
    decideExternalChartLoad({
      isolatedRehearsal: false,
      saveData: true,
      nearViewport: false,
      userRequested: true
    }),
    "load",
    "Explicit user action may override low-bandwidth and viewport deferral."
  );

  const component = readFileSync(
    "src/components/market/tradingview-advanced-chart.tsx",
    "utf8"
  );
  const styles = readFileSync(
    "src/components/market/tradingview-advanced-chart.module.css",
    "utf8"
  );
  const networkPreference = readFileSync(
    "src/modules/market-data/browser-network-preference.ts",
    "utf8"
  );
  const browser = readFileSync(
    "scripts/product-rehearsal/test-browser.mjs",
    "utf8"
  );
  const pkg = readFileSync("package.json", "utf8");
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");

  for (const required of [
    "browserSaveDataEnabled",
    "navigator",
    "IntersectionObserver",
    'rootMargin: "320px 0px"',
    'decision !== "load"',
    "Data Saver is on.",
    "Load external chart",
    "Market chart will load when this section is near the viewport.",
    "External market widgets are disabled in the isolated local rehearsal.",
    "decideExternalChartLoad"
  ]) {
    assert.ok(
      component.includes(required),
      `TradingView low-bandwidth integration is missing: ${required}`
    );
  }

  assert.ok(
    networkPreference.includes("connection?.saveData === true"),
    "Shared browser network preference must read only the explicit Data Saver flag."
  );

  assert.ok(
    component.indexOf("if (decision !== \"load\")") <
      component.indexOf("const loader = ensureTradingViewModule();"),
    "External TradingView module creation must stay behind the reviewed load decision."
  );

  assert.ok(
    styles.includes(".statusAction") &&
      styles.includes(".statusAction:focus-visible") &&
      styles.includes("min-height: 42px"),
    "Data Saver opt-in must remain keyboard-visible and use a practical tap target."
  );

  assert.ok(
    browser.includes(
      'getByText("External market widgets are disabled in the isolated local rehearsal.", { exact: true })'
    ),
    "Product browser rehearsal must continue proving the isolated external-widget block."
  );

  assert.ok(
    pkg.includes(
      '"test:external-chart-loading": "node scripts/test-external-chart-loading.mjs"'
    ) &&
      pkg.includes("npm run test:external-chart-loading"),
    "External chart loading regression must be part of npm verify."
  );

  assert.ok(
    ci.includes("npm run test:external-chart-loading"),
    "CI must execute the external chart loading regression explicitly."
  );

  for (const forbidden of [
    "dangerouslySetInnerHTML",
    "document.write(",
    "localStorage",
    "sessionStorage"
  ]) {
    assert.ok(
      !component.includes(forbidden),
      `External chart loading must not introduce unsafe or persistent consent behavior: ${forbidden}`
    );
  }

  console.log(
    "External chart loading tests passed: rehearsal precedence, Data Saver opt-in, near-viewport lazy loading, safe module gating and accessibility treatment verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
