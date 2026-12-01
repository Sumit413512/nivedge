import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-review-preset-backup-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-review-preset-backup.ts",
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
  const backup = require(join(temp, "modules/paper-trading/broker-derivative-review-preset-backup.js"));

  let stored = null;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (_key, value) => { stored = value; }
    }
  });

  const sensitiveQuery = "private review-note phrase";
  presets.createBrokerDerivativeReviewPreset(
    "view_1",
    "NFO wins",
    {
      ...filters.defaultBrokerDerivativeReviewFilter,
      query: sensitiveQuery,
      outcome: "win",
      exchange: "NFO",
      instrumentType: "CE"
    },
    Date.parse("2026-12-01T15:00:00.000Z")
  );
  presets.createBrokerDerivativeReviewPreset(
    "view_2",
    "BFO reviewed",
    {
      ...filters.defaultBrokerDerivativeReviewFilter,
      query: "another private phrase",
      exchange: "BFO",
      notes: "reviewed",
      closedFrom: "2026-12-01",
      closedTo: "2026-12-31"
    },
    Date.parse("2026-12-01T15:01:00.000Z")
  );

  const exported = backup.createBrokerDerivativeReviewPresetBackup(
    Date.parse("2026-12-01T16:00:00.000Z")
  );
  const decoded = JSON.parse(exported);
  assert.equal(decoded.format, "nivedge-broker-derivative-review-presets-backup");
  assert.equal(decoded.version, 1);
  assert.equal(decoded.presets.length, 2);
  assert(decoded.presets.every(item => item.filter.query === ""));
  assert(!exported.includes(sensitiveQuery));
  assert(!exported.includes("review_note"));
  assert(!exported.includes("instrumentToken"));
  assert(!exported.includes("exchangeToken"));

  stored = null;
  const restored = backup.importBrokerDerivativeReviewPresetBackup(exported);
  assert.equal(restored.addedPresets, 2);
  assert.equal(restored.unchangedPresets, 0);
  assert.equal(restored.presets.length, 2);

  const replay = backup.importBrokerDerivativeReviewPresetBackup(exported);
  assert.equal(replay.addedPresets, 0);
  assert.equal(replay.unchangedPresets, 2);

  presets.createBrokerDerivativeReviewPreset(
    "local_only",
    "Local only",
    { ...filters.defaultBrokerDerivativeReviewFilter, direction: "short" },
    Date.parse("2026-12-01T16:05:00.000Z")
  );
  const merged = backup.importBrokerDerivativeReviewPresetBackup(exported);
  assert.equal(merged.addedPresets, 0);
  assert.equal(merged.unchangedPresets, 2);
  assert.equal(merged.presets.length, 3);
  assert(merged.presets.some(item => item.id === "local_only"));

  const beforeConflict = stored;
  const conflict = JSON.parse(exported);
  conflict.presets[0].name = "Conflicting name";
  assert.throws(
    () => backup.importBrokerDerivativeReviewPresetBackup(JSON.stringify(conflict)),
    TypeError
  );
  assert.equal(stored, beforeConflict);

  const queryLeak = JSON.parse(exported);
  queryLeak.presets[0].filter.query = "must not persist";
  assert.throws(
    () => backup.importBrokerDerivativeReviewPresetBackup(JSON.stringify(queryLeak)),
    TypeError
  );

  const duplicate = JSON.parse(exported);
  duplicate.presets.push(duplicate.presets[0]);
  assert.throws(
    () => backup.importBrokerDerivativeReviewPresetBackup(JSON.stringify(duplicate)),
    TypeError
  );

  assert.throws(
    () => backup.importBrokerDerivativeReviewPresetBackup("{bad-json"),
    TypeError
  );
  assert.throws(
    () => backup.importBrokerDerivativeReviewPresetBackup(
      "x".repeat(backup.brokerDerivativeReviewPresetBackupByteLimit + 1)
    ),
    RangeError
  );
  assert.throws(
    () => backup.createBrokerDerivativeReviewPresetBackup(-1),
    RangeError
  );

  stored = null;
  for (let index = 0; index < presets.brokerDerivativeReviewPresetLimit; index += 1) {
    presets.createBrokerDerivativeReviewPreset(
      "capacity_" + index,
      "View " + index,
      filters.defaultBrokerDerivativeReviewFilter,
      Date.parse("2026-12-01T17:00:00.000Z") + index
    );
  }
  const fullBackup = backup.createBrokerDerivativeReviewPresetBackup();
  stored = null;
  presets.createBrokerDerivativeReviewPreset(
    "local_overflow",
    "Local overflow seed",
    filters.defaultBrokerDerivativeReviewFilter
  );
  assert.throws(
    () => backup.importBrokerDerivativeReviewPresetBackup(fullBackup),
    RangeError
  );

  console.log("Derivative saved-view backup tests passed: structural-filter-only export, sensitive-query exclusion, strict restore, idempotent replay, merge preservation, conflict atomicity, duplicate/query-leak rejection and capacity bounds verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
