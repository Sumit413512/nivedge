import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-draft-backup-"));
try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/manual-drafts.ts", "--target", "ES2022", "--module", "commonjs",
    "--outDir", temp, "--skipLibCheck", "--strict", "--ignoreConfig"
  ], { encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  const require = createRequire(import.meta.url);
  const api = require(join(temp, "modules/paper-trading/manual-drafts.js"));
  let stored = null, writes = 0, failWrite = false;
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: () => stored,
    setItem: (_key, value) => { if (failWrite) throw new Error("quota"); stored = value; writes++; }
  }});
  const draft = { symbol: "NIFTY", direction: "long", quantity: 10, entry: 100, stop: 95,
    target: 110, fees: 2, slippage: 0.1, note: "Hypothetical only - ?????" };
  const wrap = drafts => JSON.stringify({ format: "nivedge-paper-drafts", version: 1, drafts });
  api.saveManualDraft(draft);
  const backup = api.exportManualDrafts();
  assert.deepEqual(api.parseManualDraftBackup(backup), [draft]);
  stored = null;
  assert.equal(api.importManualDrafts(backup).added, 1);
  assert.deepEqual(api.readManualDrafts(), [draft]);
  const beforeReplay = writes;
  assert.equal(api.importManualDrafts(backup).skipped, 1);
  assert.equal(writes, beforeReplay, "retry must not write or duplicate");
  assert.equal(api.importManualDrafts(wrap([{ ...draft, note: "do not replace" }])).skipped, 1);
  assert.equal(api.readManualDrafts()[0].note, draft.note);
  const invalid = ["{", "null", "[]", wrap([draft, draft]), wrap([{ ...draft, direction: "invalid" }]),
    wrap([{ ...draft, stop: 101 }]), wrap([{ ...draft, quantity: 1.5 }]), wrap([{ ...draft, symbol: "UNKNOWN" }]),
    wrap([{ ...draft, expiry: "2026-02-30" }]), wrap([{ ...draft, strike: 100 }]),
    wrap([{ ...draft, optionSide: "call" }]), wrap([{ ...draft, expiry: "2026-12-31", strike: 200, optionSide: "invalid" }]),
    wrap([{ ...draft, note: "x".repeat(501) }]), wrap([{ ...draft, fees: -1 }]),
    wrap([{ ...draft, executionStatus: "filled" }]), wrap(Array(31).fill(draft)),
    JSON.stringify({ format: "nivedge-paper-drafts", version: 2, drafts: [draft] }),
    "??".repeat(33000)];
  for (const value of invalid) {
    const previous = stored, count = writes;
    assert.throws(() => api.importManualDrafts(value));
    assert.equal(stored, previous); assert.equal(writes, count);
  }
  const extra = { ...draft, expiry: "2026-12-31", strike: 200 };
  failWrite = true;
  const unchanged = stored;
  assert.throws(() => api.importManualDrafts(wrap([extra])));
  assert.equal(stored, unchanged);
  failWrite = false;
  assert.equal(api.importManualDrafts(wrap([extra])).added, 1);
  assert.equal(api.readManualDrafts().length, 2);
  const call = { ...extra, optionSide: "call", note: "Call contract" };
  const put = { ...extra, optionSide: "put", note: "Put contract" };
  assert.equal(api.importManualDrafts(wrap([call, put])).added, 2);
  assert.equal(api.readManualDrafts().length, 4, "call and put drafts at one strike must remain distinct");
  assert.notEqual(api.draftKey(call), api.draftKey(put));
  stored = JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ ...extra, strike: i + 1 })));
  const full = stored;
  assert.throws(() => api.importManualDrafts(wrap([draft])), RangeError);
  assert.equal(stored, full);
  console.log(`Manual draft backup: round trip, retry, conflict, ${invalid.length} invalid inputs, storage failure and capacity checks passed.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
