import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-alert-delivery-"));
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
      "src/modules/watchlists/browser-alert-delivery.ts",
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
    "Browser alert delivery module compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const delivery = require(
    join(temp, "modules/watchlists/browser-alert-delivery.js"),
  );
  const triggered = {
    alertId: "alert-1",
    instrumentKey: "NIFTY",
    evaluation: { status: "triggered", currentPrice: 25000 },
  };

  const denied = delivery.planBrowserAlertDeliveries(
    delivery.emptyBrowserAlertDeliveryState(),
    [triggered],
    false,
  );
  assert.equal(denied.deliveries.length, 0);
  assert.deepEqual(denied.state.triggeredAlertIds, []);

  const first = delivery.planBrowserAlertDeliveries(
    denied.state,
    [triggered],
    true,
  );
  assert.equal(first.deliveries.length, 1);
  assert.deepEqual(first.state.triggeredAlertIds, ["alert-1"]);

  const duplicate = delivery.planBrowserAlertDeliveries(
    first.state,
    [triggered],
    true,
  );
  assert.equal(
    duplicate.deliveries.length,
    0,
    "A sustained condition must not notify twice",
  );

  const rearmed = delivery.planBrowserAlertDeliveries(
    duplicate.state,
    [{ ...triggered, evaluation: { status: "waiting", currentPrice: 24000 } }],
    true,
  );
  assert.deepEqual(rearmed.state.triggeredAlertIds, []);
  const second = delivery.planBrowserAlertDeliveries(
    rearmed.state,
    [triggered],
    true,
  );
  assert.equal(
    second.deliveries.length,
    1,
    "A condition must notify after returning to waiting",
  );

  const unavailable = delivery.planBrowserAlertDeliveries(
    first.state,
    [
      {
        ...triggered,
        evaluation: { status: "unavailable", reason: "No price" },
      },
    ],
    true,
  );
  assert.deepEqual(unavailable.state.triggeredAlertIds, ["alert-1"]);
  assert.equal(unavailable.deliveries.length, 0);

  const removed = delivery.planBrowserAlertDeliveries(first.state, [], true);
  assert.deepEqual(removed.state.triggeredAlertIds, []);
  assert.deepEqual(
    delivery.decodeBrowserAlertDeliveryState({
      version: 1,
      triggeredAlertIds: ["alert-1", "alert-1", "", 4],
    }).triggeredAlertIds,
    ["alert-1"],
  );

  console.log(
    "Browser alert delivery tests passed: permission gating, sustained-condition deduplication, re-arming, outage handling and cleanup verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
