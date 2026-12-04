import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-account-monitoring-"));
try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/watchlists/browser-market-monitoring.ts",
      "src/modules/watchlists/account-market-monitoring.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--rootDir",
      "src",
      "--outDir",
      temp,
      "--skipLibCheck",
      "--strict",
      "--lib",
      "ES2022,DOM",
      "--ignoreConfig",
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32",
    },
  );
  assert.equal(
    compiled.status,
    0,
    "Account monitoring module compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const module = require(
    join(temp, "modules/watchlists/account-market-monitoring.js"),
  );
  const state = module.accountMarketMonitoringState(
    [{ instrument_key: "NIFTY" }, { instrument_key: "UNKNOWN" }],
    [
      {
        alert_id: "85000000-0000-4000-8000-000000000001",
        instrument_key: "crypto:spot:BTCUSD",
        direction: "below",
        target: "70000.25",
        enabled: true,
        created_at: "2026-12-03T00:00:00.000Z",
      },
    ],
  );
  assert.deepEqual(state.instruments, ["NIFTY"]);
  assert.equal(state.alerts.length, 1);
  assert.equal(state.alerts[0].target, 70000.25);
  assert.equal(
    module.accountMarketMonitoringState(null, null).alerts.length,
    0,
  );
  assert.equal(
    module.accountAllowsNotificationDelivery({ status: "signed-out" }),
    true,
    "Signed-out browser alerts retain explicit device-only notification behavior.",
  );
  assert.equal(
    module.accountAllowsNotificationDelivery({
      status: "unavailable",
      notificationIntent: false,
    }),
    false,
    "A verified account preference must pause foreground delivery even when durable monitoring falls back.",
  );
  assert.equal(
    module.accountAllowsNotificationDelivery({
      status: "ready",
      state,
      notificationIntent: true,
    }),
    true,
    "A verified account preference may allow foreground delivery, subject to browser permission.",
  );

  const actions = readFileSync("src/app/watchlist/actions.ts", "utf8");
  const server = readFileSync(
    "src/modules/watchlists/account-market-monitoring-server.ts",
    "utf8",
  );
  for (const guard of [
    "requireCustomerAuthAction()",
    "client.auth.getUser()",
    "isVerifiedCustomer(data.user)",
    "readWatchInstrumentKey",
    "readPriceAlertTarget",
    "uuidPattern",
  ])
    assert.ok(
      actions.includes(guard),
      `Account monitoring actions are missing ${guard}`,
    );
  assert.ok(
    !actions.includes("service_role") && !actions.includes("user_metadata"),
    "Monitoring authorization must rely on the customer session and RLS only.",
  );
  assert.ok(
    server.includes("readCustomerPreferences") &&
      server.includes("priceAlertNotificationIntent") &&
      server.includes("notificationIntent"),
    "Account monitoring must consume the saved notification intent without treating it as authorization.",
  );
  console.log(
    "Account market monitoring tests passed: row decoding, numeric normalization, authenticated action guards and foreground notification-intent gating verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
