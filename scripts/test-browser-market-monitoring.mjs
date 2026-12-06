import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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

  assert.equal(monitoring.readPriceAlertTarget(1_000_000_000_000), 1_000_000_000_000);
  assert.equal(monitoring.readPriceAlertTarget(1_000_000_000_001), null);
  const full = {
    ...withAlert,
    alerts: Array.from({ length: monitoring.maxBrowserPriceAlerts }, (_, index) => ({
      ...alert, id: "alert-" + index
    }))
  };
  assert.throws(() => monitoring.withPriceAlert(full, alert), /Price alert limit reached/);
  const unwatched = monitoring.withWatchInstrument(full, alert.instrumentKey, false);
  const paused = monitoring.withPriceAlert(unwatched, { ...full.alerts[0], enabled: false });
  assert.equal(paused.alerts[0].enabled, false);
  assert.deepEqual(paused.alerts.map(({ id }) => id), full.alerts.map(({ id }) => id));
  assert.deepEqual(paused.instruments, [], "Pausing an alert must respect an explicitly removed watch item.");

  const draft = readFileSync("supabase/drafts/029_durable_watchlists_and_price_alerts.sql", "utf8");
  const [instrumentEnum] = draft.match(/create type public\.market_monitor_instrument as enum \([\s\S]*?\);/i);
  assert.deepEqual(
    [...instrumentEnum.matchAll(/'([^']+)'/g)].map((match) => match[1]),
    monitoring.watchInstrumentCatalog.map(({ key }) => key),
    "The durable draft must use the same instrument keys as existing browser alerts."
  );

  const removed = monitoring.withoutPriceAlert(withAlert, "nifty-above");
  assert.equal(removed.alerts.length, 0);
  assert.deepEqual(removed.instruments, ["NIFTY"], "Removing an alert must not silently remove the watchlist item.");

  const page = readFileSync("src/app/watchlist/page.tsx", "utf8");
  const workspace = readFileSync("src/app/watchlist/watchlist-workspace.tsx", "utf8");
  const styles = readFileSync("src/app/watchlist/watchlist-workspace.module.css", "utf8");
  const markets = readFileSync("src/app/markets/market-discovery.tsx", "utf8");
  const command = readFileSync("src/components/global-command-dialog.tsx", "utf8");
  const browser = readFileSync("scripts/product-rehearsal/test-browser.mjs", "utf8");
  const pkg = readFileSync("package.json", "utf8");
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");

  const normalizedWorkspace = workspace.replace(/\s+/g, " ");
  for (const required of [
    "readOptionsWorkspace()",
    "readKrakenCryptoMarket()",
    "readKrakenPerpetualMarket()",
    "WatchlistWorkspace"
  ]) {
    assert.ok(page.includes(required), `Watchlist route is missing: ${required}`);
  }

  for (const required of [
    "BROWSER-SAVED · FOREGROUND EVALUATION",
    "does not claim server-side background monitoring",
    "Enable browser notifications",
    "Notification.requestPermission()",
    "Refresh market snapshots",
    "Create an alert",
    "Level met in snapshot",
    "Price unavailable",
    "Saved price alerts"
  ]) {
    assert.ok(normalizedWorkspace.includes(required), `Watchlist workspace is missing: ${required}`);
  }

  assert.ok(
    workspace.includes("accountAllowsNotificationDelivery") &&
      workspace.includes(
        'notificationPermission === "granted" && accountAllowsNotifications',
      ) &&
      workspace.includes("Account preference allows price-alert notifications.") &&
      workspace.includes("Price-alert notification intent is off in"),
    "Signed-in notification intent must gate foreground delivery without replacing device permission.",
  );

  for (const forbidden of [
    "setInterval(",
    "serviceWorker",
    "submitOrder(",
    "placeOrder(",
    "createClient(",
    "supabase.",
    "Math.random(",
    "fetch("
  ]) {
    assert.ok(!workspace.includes(forbidden), `Watchlist workspace must not imply background/provider/execution behavior: ${forbidden}`);
  }

  assert.ok(
    markets.includes("localStorage.setItem") &&
      markets.includes("marketMonitoringStorageKey") &&
      markets.includes("decodeLegacyIndexWatchlist") &&
      !markets.includes("sessionStorage.setItem"),
    "Markets watchlist must persist through the shared browser state while retaining one-way legacy migration."
  );
  assert.ok(
    command.includes('href: "/watchlist"') &&
      browser.includes('page.goto(base + "/watchlist")') &&
      browser.includes("after-watchlist-alert.png"),
    "Watchlist workspace must be discoverable and exercised by the product browser rehearsal."
  );
  assert.ok(
    /@media\s*\(max-width:\s*700px\)/.test(styles) &&
      /@media\s*\(prefers-color-scheme:\s*dark\)/.test(styles) &&
      styles.includes(":focus-visible") &&
      styles.includes("prefers-reduced-motion"),
    "Watchlist workspace must preserve responsive, dark-mode, keyboard-focus and reduced-motion behavior."
  );
  assert.ok(
    pkg.includes('"test:browser-market-monitoring": "node scripts/test-browser-market-monitoring.mjs && node scripts/test-account-market-monitoring.mjs && node scripts/test-browser-alert-delivery.mjs"') &&
      pkg.includes("npm run test:browser-market-monitoring"),
    "Browser market monitoring regression must be part of npm verify."
  );
  assert.ok(
    ci.includes("npm run test:browser-market-monitoring"),
    "CI must execute the browser market monitoring regression explicitly."
  );

  console.log(
    "Browser market monitoring tests passed: schema sanitization, legacy index migration, watchlist persistence, price-alert evaluation and account-intent delivery gating verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
