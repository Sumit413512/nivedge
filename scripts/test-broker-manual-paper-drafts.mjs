import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-broker-manual-drafts-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-manual-drafts.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--outDir", temp,
    "--skipLibCheck",
    "--strict",
    "--lib", "ES2022,DOM",
    "--ignoreConfig"
  ], { encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);

  const require = createRequire(import.meta.url);
  const api = require(join(temp, "modules/paper-trading/broker-manual-drafts.js"));

  let stored = null;
  let writes = 0;
  let failWrite = false;
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (_key, value) => {
        if (failWrite) throw new Error("quota");
        stored = value;
        writes += 1;
      }
    }
  });

  const draft = {
    exchange: "NSE",
    symbol: "INFY",
    direction: "long",
    quantity: 10,
    entry: 100,
    stop: 95,
    target: 110,
    fees: 2,
    slippage: 0.1,
    note: "Manual broker-linked hypothesis only."
  };

  const estimate = api.estimateBrokerManualDraft(draft);
  assert.equal(estimate.notional, 1000);
  assert.equal(estimate.costs, 3);
  assert.equal(estimate.risk, 53);
  assert.equal(estimate.reward, 97);

  assert.deepEqual(api.saveBrokerManualDraft(draft), [draft]);
  assert.deepEqual(api.readBrokerManualDrafts(), [draft]);
  assert.equal(api.brokerManualDraftKey(draft), "NSE:INFY");

  const updated = { ...draft, quantity: 20, note: "Updated same instrument" };
  assert.deepEqual(api.saveBrokerManualDraft(updated), [updated]);
  assert.equal(api.readBrokerManualDrafts().length, 1, "saving same broker instrument must replace the session draft");

  const backup = api.exportBrokerManualDrafts();
  assert.deepEqual(api.parseBrokerManualDraftBackup(backup), [updated]);
  stored = null;
  const restored = api.importBrokerManualDrafts(backup);
  assert.equal(restored.added, 1);
  assert.equal(restored.skipped, 0);
  assert.deepEqual(api.readBrokerManualDrafts(), [updated]);

  const beforeReplay = writes;
  assert.equal(api.importBrokerManualDrafts(backup).skipped, 1);
  assert.equal(writes, beforeReplay, "replaying the same backup must not write or duplicate");

  const wrap = drafts => JSON.stringify({ format: "nivedge-broker-paper-drafts", version: 1, drafts });
  const invalid = [
    "{",
    "null",
    "[]",
    wrap([updated, updated]),
    wrap([{ ...updated, exchange: "NFO" }]),
    wrap([{ ...updated, exchange: "UNSAFE" }]),
    wrap([{ ...updated, symbol: "<script>" }]),
    wrap([{ ...updated, direction: "neutral" }]),
    wrap([{ ...updated, quantity: 1.5 }]),
    wrap([{ ...updated, stop: 101 }]),
    wrap([{ ...updated, target: 90 }]),
    wrap([{ ...updated, fees: -1 }]),
    wrap([{ ...updated, note: "x".repeat(501) }]),
    wrap([(() => { const { target: _target, ...withoutTarget } = updated; return withoutTarget; })()]),
    JSON.stringify({ format: "nivedge-broker-paper-drafts", version: 2, drafts: [updated] }),
    "x".repeat(130000)
  ];

  for (const value of invalid) {
    const previous = stored;
    const count = writes;
    assert.throws(() => api.importBrokerManualDrafts(value));
    assert.equal(stored, previous);
    assert.equal(writes, count);
  }

  const tcs = { ...draft, symbol: "TCS", note: "Second instrument" };
  failWrite = true;
  const unchanged = stored;
  assert.throws(() => api.saveBrokerManualDraft(tcs));
  assert.equal(stored, unchanged);
  failWrite = false;
  api.saveBrokerManualDraft(tcs);
  assert.equal(api.readBrokerManualDrafts().length, 2);

  const removed = api.removeBrokerManualDraft("NSE:INFY");
  assert.deepEqual(removed.map(item => item.symbol), ["TCS"]);

  stored = JSON.stringify(Array.from({ length: 30 }, (_, index) => ({
    ...draft,
    symbol: "TEST" + String(index + 1)
  })));
  assert.throws(() => api.saveBrokerManualDraft({ ...draft, symbol: "EXTRA" }), RangeError);

  console.log("Broker manual paper-draft tests passed: NSE/BSE-only validation, unit-based risk estimates, replacement, backup/restore, invalid-data rejection, storage failure, removal and capacity boundaries verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
