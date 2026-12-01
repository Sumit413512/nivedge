import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-review-saved-views-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-review-presets.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--skipLibCheck",
    "--strict",
    "--lib", "ES2022,DOM",
    "--ignoreConfig"
  ], { encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);

  const require = createRequire(import.meta.url);
  const filters = require(join(temp, "modules/paper-trading/broker-derivative-review-filter.js"));
  const presets = require(join(temp, "modules/paper-trading/broker-derivative-review-presets.js"));

  let stored = null;
  let writes = 0;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (_key, value) => {
        stored = value;
        writes += 1;
      }
    }
  });

  const filter = {
    ...filters.defaultBrokerDerivativeReviewFilter,
    query: "private note phrase",
    outcome: "win",
    exchange: "NFO",
    instrumentType: "CE",
    closedFrom: "2026-12-01",
    closedTo: "2026-12-31",
    sort: "best_net"
  };

  const created = presets.createBrokerDerivativeReviewPreset(
    "preset_1",
    "  NFO December wins  ",
    filter,
    Date.parse("2026-12-01T15:00:00.000Z")
  );
  assert.equal(created.status, "created");
  assert.equal(created.preset.name, "NFO December wins");
  assert.equal(created.preset.filter.query, "");
  assert.equal(created.preset.filter.outcome, "win");
  assert.equal(created.preset.filter.exchange, "NFO");
  assert.equal(created.preset.filter.instrumentType, "CE");
  assert.equal(created.preset.filter.closedFrom, "2026-12-01");
  assert.equal(created.preset.filter.closedTo, "2026-12-31");
  assert.equal(presets.readBrokerDerivativeReviewPresets().length, 1);
  assert(!stored.includes("private note phrase"));

  const writesBeforeReplay = writes;
  const replay = presets.createBrokerDerivativeReviewPreset(
    "preset_1",
    "NFO December wins",
    filter,
    Date.parse("2026-12-01T15:05:00.000Z")
  );
  assert.equal(replay.status, "already_saved");
  assert.equal(writes, writesBeforeReplay);

  assert.throws(
    () => presets.createBrokerDerivativeReviewPreset(
      "preset_1",
      "Different name",
      filter,
      Date.parse("2026-12-01T15:06:00.000Z")
    ),
    TypeError
  );
  assert.throws(
    () => presets.createBrokerDerivativeReviewPreset(
      "bad id!",
      "Invalid id",
      filter
    ),
    TypeError
  );
  assert.throws(
    () => presets.createBrokerDerivativeReviewPreset(
      "preset_bad_name",
      "   ",
      filter
    ),
    RangeError
  );
  assert.throws(
    () => presets.createBrokerDerivativeReviewPreset(
      "preset_bad_filter",
      "Bad filter",
      { ...filter, exchange: "NSE" }
    ),
    TypeError
  );
  assert.throws(
    () => presets.createBrokerDerivativeReviewPreset(
      "preset_bad_time",
      "Bad time",
      filter,
      -1
    ),
    RangeError
  );

  const missing = presets.removeBrokerDerivativeReviewPreset("missing");
  assert.equal(missing.status, "not_found");
  const removed = presets.removeBrokerDerivativeReviewPreset("preset_1");
  assert.equal(removed.status, "removed");
  assert.equal(removed.presets.length, 0);
  assert.equal(presets.readBrokerDerivativeReviewPresets().length, 0);

  stored = "{broken-json";
  assert.deepEqual(presets.readBrokerDerivativeReviewPresets(), []);

  stored = JSON.stringify([{
    id: "preset_query_leak",
    name: "Leaking query",
    createdAt: "2026-12-01T15:00:00.000Z",
    filter
  }]);
  assert.deepEqual(presets.readBrokerDerivativeReviewPresets(), []);

  stored = null;
  for (let index = 0; index < presets.brokerDerivativeReviewPresetLimit; index += 1) {
    const item = presets.createBrokerDerivativeReviewPreset(
      "capacity_" + index,
      "View " + (index + 1),
      { ...filters.defaultBrokerDerivativeReviewFilter, direction: index % 2 ? "short" : "long" },
      Date.parse("2026-12-01T16:00:00.000Z") + index * 1_000
    );
    assert.equal(item.status, "created");
  }
  assert.equal(
    presets.readBrokerDerivativeReviewPresets().length,
    presets.brokerDerivativeReviewPresetLimit
  );
  assert.throws(
    () => presets.createBrokerDerivativeReviewPreset(
      "capacity_overflow",
      "Overflow",
      filters.defaultBrokerDerivativeReviewFilter
    ),
    RangeError
  );

  const duplicated = JSON.parse(stored);
  duplicated[1].id = duplicated[0].id;
  stored = JSON.stringify(duplicated);
  assert.deepEqual(presets.readBrokerDerivativeReviewPresets(), []);

  console.log("Broker derivative saved review-view tests passed: structural-filter persistence, free-text-query exclusion, idempotent creation, strict identity/name/filter/time validation, removal, corruption fail-closed behavior and bounded capacity verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
