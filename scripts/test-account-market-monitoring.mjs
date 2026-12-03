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

  const actions = readFileSync("src/app/watchlist/actions.ts", "utf8");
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
  console.log(
    "Account market monitoring tests passed: row decoding, numeric normalization and authenticated action guards verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
