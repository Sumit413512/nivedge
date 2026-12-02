import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-market-monitoring-"));

try {
  const tsc = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compiled = spawnSync(tsc, [
    "src/modules/watchlists/browser-market-monitoring.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--skipLibCheck",
    "--strict",
    "--lib", "ES2022,DOM",
    "--ignoreConfig"
  ], { encoding: "utf8", shell: process.platform === "win32" });

  assert.equal(compiled.status, 0, (compiled.stdout ?? "") + (compiled.stderr ?? ""));
  const require = createRequire(import.meta.url);
  const monitoring = require(join(temp, "modules/watchlists/browser-market-monitoring.js"));

  const empty = monitoring.emptyBrowserMarketMonitoringState();
  assert.deepEqual(empty, { version: 1, instruments: [], alerts: [] });

  const decoded = monitoring.decodeBrowserMarketMonitoringState({
    version: 1,
    instruments: ["NIFTY", "NIFTY", "crypto:spot:BTCUSD", "bad"],
    alerts: [
      {
        id: "btc-up",
        instrumentKey: "crypto:spot:BTCUSD",
        direction: "above",
        target: 100000,
        enabled: true,
        createdAt: "2026-12-02T09:00:00.000Z"
      },
      {
        id: "bad",
        instrumentKey: "bad",
        direction: "above",
        target: 1,
        enabled: true,
        createdAt: "2026-12-02T09:00:00.000Z"
      }
    ]
  });
  assert.deepEqual(decoded.instruments, ["NIFTY", "crypto:spot:BTCUSD"]);
  assert.equal(decoded.alerts.length, 1);
  assert.equal(decoded.alerts[0].id, "btc-up");

  assert.deepEqual(
    monitoring.decodeLegacyIndexWatchlist(["BANKNIFTY", "bad", "BANKNIFTY", "FINNIFTY"]),
    ["BANKNIFTY", "FINNIFTY"]
  );

  const withWatch = monitoring.withWatchInstrument(empty, "NIFTY", true);
  assert.deepEqual(withWatch.instruments, ["NIFTY"]);
  assert.deepEqual(
    monitoring.withWatchInstrument(withWatch, "NIFTY", false).instruments,
    []
  );

  const alert = {
    id: "nifty-above",
    instrumentKey: "NIFTY",
    direction: "above",
    target: 25000,
    enabled: true,
    createdAt: "2026-12-02T09:00:00.000Z"
  };
  const withAlert = monitoring.withPriceAlert(empty, alert);
  assert.deepEqual(withAlert.instruments, ["NIFTY"], "Adding an alert should also watch the instrument.");
  assert.equal(withAlert.alerts.length, 1);
  assert.equal(JSON.parse(monitoring.serializeBrowserMarketMonitoringState(withAlert)).version, 1);

  assert.deepEqual(
    monitoring.evaluatePriceAlert(alert, 25100),
    { status: "triggered", currentPrice: 25100 }
  );
  assert.deepEqual(
    monitoring.evaluatePriceAlert(alert, 24900),
    { status: "waiting", currentPrice: 24900 }
  );
  assert.deepEqual(
    monitoring.evaluatePriceAlert({ ...alert, direction: "below" }, 24900),
    { status: "triggered", currentPrice: 24900 }
  );
  assert.equal(monitoring.evaluatePriceAlert(alert, null).status, "unavailable");
  assert.equal(monitoring.evaluatePriceAlert({ ...alert, enabled: false }, 25100).status, "disabled");

  assert.throws(
    () => monitoring.withPriceAlert(empty, { ...alert, target: -1 }),
    /Invalid price alert/
  );

  const removed = monitoring.withoutPriceAlert(withAlert, "nifty-above");
  assert.equal(removed.alerts.length, 0);
  assert.deepEqual(removed.instruments, ["NIFTY"], "Removing an alert must not silently remove the watchlist item.");

  console.log(
    "Browser market monitoring tests passed: schema sanitization, legacy index migration, watchlist persistence helpers and price-alert evaluation verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
