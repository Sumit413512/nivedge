import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-live-stream-low-bandwidth-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, [
    "src/modules/market-data/browser-network-preference.ts",
    "src/modules/market-data/live-market-stream-policy.ts",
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
    "Live stream low-bandwidth policy compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const { browserSaveDataEnabled } = require(
    join(temp, "modules/market-data/browser-network-preference.js")
  );
  const { decideLiveMarketStreamConnection } = require(
    join(temp, "modules/market-data/live-market-stream-policy.js")
  );

  assert.equal(browserSaveDataEnabled(undefined), false);
  assert.equal(browserSaveDataEnabled({}), false);
  assert.equal(browserSaveDataEnabled({ connection: { saveData: false } }), false);
  assert.equal(browserSaveDataEnabled({ connection: { saveData: true } }), true);

  assert.equal(
    decideLiveMarketStreamConnection({
      enabled: false,
      clientPolicyReady: true,
      saveData: true,
      userRequested: true
    }),
    "disabled",
    "Environment/product disable must remain stronger than user override."
  );
  assert.equal(
    decideLiveMarketStreamConnection({
      enabled: true,
      clientPolicyReady: false,
      saveData: false,
      userRequested: true
    }),
    "checking_network",
    "No live WebSocket may open before browser network preference is known."
  );
  assert.equal(
    decideLiveMarketStreamConnection({
      enabled: true,
      clientPolicyReady: true,
      saveData: true,
      userRequested: false
    }),
    "deferred_save_data"
  );
  assert.equal(
    decideLiveMarketStreamConnection({
      enabled: true,
      clientPolicyReady: true,
      saveData: true,
      userRequested: true
    }),
    "connect",
    "Explicit user action may override Data Saver for the current symbol."
  );
  assert.equal(
    decideLiveMarketStreamConnection({
      enabled: true,
      clientPolicyReady: true,
      saveData: false,
      userRequested: false
    }),
    "connect"
  );

  const component = readFileSync(
    "src/components/market/live-crypto-stream.tsx",
    "utf8"
  );
  const styles = readFileSync(
    "src/components/market/live-crypto-stream.module.css",
    "utf8"
  );
  const browser = readFileSync("scripts/product-rehearsal/test-browser.mjs", "utf8");

  for (const required of [
    "browserSaveDataEnabled",
    "decideLiveMarketStreamConnection",
    'connectionDecision!=="connect"',
    "userRequestedSymbol===symbol",
    "setUserRequestedSymbol(null)",
    "setUserRequestedSymbol(symbol)",
    'connection?.addEventListener?.("change",refresh)',
    "Data Saver is on. Live streaming is paused; the REST snapshot remains available.",
    "Start live stream",
    "REST snapshot retained · continuous WebSocket paused by Data Saver"
  ]) {
    assert.ok(
      component.includes(required),
      `Live crypto Data Saver integration is missing: ${required}`
    );
  }

  assert.ok(
    component.indexOf('connectionDecision!=="connect"') <
      component.indexOf("new WebSocket("),
    "WebSocket creation must remain behind the reviewed connection decision."
  );

  assert.ok(
    styles.includes(".streamAction") &&
      styles.includes(".streamAction:focus-visible") &&
      styles.includes("min-height:42px"),
    "Data Saver stream opt-in must retain visible keyboard focus and a practical touch target."
  );

  assert.ok(
    browser.includes(
      'getByText("Streaming disabled in isolated rehearsal.", { exact: true })'
    ) &&
      browser.includes(
        'getByRole("button", { name: "Start live stream", exact: true }).count()'
      ),
    "Product rehearsal must prove isolated mode does not expose a live-stream override."
  );

  for (const forbidden of [
    "localStorage",
    "sessionStorage",
    "document.cookie",
    "navigator.sendBeacon"
  ]) {
    assert.ok(
      !component.includes(forbidden),
      `Live stream opt-in must not persist or export the user override: ${forbidden}`
    );
  }

  console.log(
    "Live stream low-bandwidth tests passed: Data Saver deferral, pre-connect policy readiness, exact-symbol opt-in, REST fallback and rehearsal precedence verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
