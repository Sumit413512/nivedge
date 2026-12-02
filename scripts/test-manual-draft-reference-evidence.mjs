import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-manual-reference-evidence-"));

try {
  const tsc = process.env.NIVEDGE_TEST_TSC ??
    resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compiled = spawnSync(tsc, [
    "src/modules/paper-trading/manual-draft-reference-evidence.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--skipLibCheck",
    "--strict",
    "--lib", "ES2022,DOM",
    "--ignoreConfig"
  ], {
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  assert.equal(
    compiled.status,
    0,
    "Manual draft reference-evidence compilation failed.\n" +
      (compiled.stdout ?? "") + "\n" + (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const api = require(join(
    temp,
    "modules/paper-trading/manual-draft-reference-evidence.js"
  ));

  const store = new Map();
  let failRead = false;
  let failWrite = false;
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: key => {
        if (failRead) throw new Error("blocked");
        return store.has(key) ? store.get(key) : null;
      },
      setItem: (key, value) => {
        if (failWrite) throw new Error("quota");
        store.set(key, String(value));
      }
    }
  });

  const draft = {
    symbol: "NIFTY",
    expiry: "2026-12-31",
    strike: 26250,
    optionSide: "call",
    direction: "long",
    quantity: 25,
    entry: 88,
    stop: 80,
    target: 100,
    fees: 2,
    slippage: 0.1,
    note: "Paper hypothesis"
  };
  const reference = {
    underlying: "NIFTY",
    expiry: "2026-12-31",
    strike: 26250,
    optionSide: "call",
    price: 88,
    instrument: "NFO:NIFTY26DEC26250CE",
    lotSize: 25,
    tickSize: 0.05,
    sourceLabel: "Zerodha Kite user-scoped full quote snapshot",
    observedAt: "2026-12-01T10:00:00.000Z",
    ageMs: 10_000,
    policyReference: "zerodha-user-scoped-option-chain-preview-v1"
  };

  const saved = api.saveManualDraftReferenceEvidence(
    draft,
    reference,
    "2026-12-01T10:00:12.000Z"
  );
  assert.equal(saved.reference.instrument, reference.instrument);
  assert.equal(saved.reference.lotSize, 25);
  assert.equal(saved.reference.tickSize, 0.05);
  assert.equal(saved.attachedAt, "2026-12-01T10:00:12.000Z");
  assert.deepEqual(
    api.readManualDraftReferenceEvidence(draft),
    saved,
    "Exact compatible draft must recover its session reference evidence."
  );

  assert.deepEqual(
    api.calculateManualDraftReferenceComparison(draft, saved),
    {
      entryDifference: 0,
      entryDifferenceTicks: 0,
      plannedLots: 1,
      relation: "equal"
    }
  );
  assert.deepEqual(
    api.calculateManualDraftReferenceComparison(
      { ...draft, entry: 90 },
      saved
    ),
    {
      entryDifference: 2,
      entryDifferenceTicks: 40,
      plannedLots: 1,
      relation: "above"
    }
  );
  assert.deepEqual(
    api.calculateManualDraftReferenceComparison(
      { ...draft, entry: 87 },
      saved
    ),
    {
      entryDifference: -1,
      entryDifferenceTicks: -20,
      plannedLots: 1,
      relation: "below"
    }
  );
  assert.deepEqual(
    api.calculateManualDraftReferenceComparison(
      { ...draft, quantity: 50 },
      saved
    ),
    {
      entryDifference: 0,
      entryDifferenceTicks: 0,
      plannedLots: 2,
      relation: "equal"
    }
  );
  assert.equal(
    api.calculateManualDraftReferenceComparison(
      { ...draft, quantity: 10 },
      saved
    ),
    null,
    "Reference comparison must fail closed when the draft no longer respects the verified lot size."
  );
  assert.equal(
    api.calculateManualDraftReferenceComparison(
      { ...draft, entry: 88.03 },
      saved
    ),
    null,
    "Reference comparison must fail closed when the draft no longer respects the verified tick size."
  );

  assert.deepEqual(
    api.readManualDraftReferenceEvidence({
      ...draft,
      note: "Edited journal note"
    }),
    saved,
    "Journal-note edits must not invalidate contract reference evidence."
  );
  assert.equal(
    api.readManualDraftReferenceEvidence({
      ...draft,
      quantity: 10
    }),
    null,
    "A draft that no longer respects verified lot size must not display stale evidence."
  );
  assert.equal(
    api.readManualDraftReferenceEvidence({
      ...draft,
      entry: 88.03
    }),
    null,
    "A draft with a non-tick-aligned price must not display stale evidence."
  );

  assert.throws(
    () => api.saveManualDraftReferenceEvidence(
      { ...draft, optionSide: "put" },
      reference,
      "2026-12-01T10:00:12.000Z"
    ),
    /does not match/
  );
  assert.throws(
    () => api.saveManualDraftReferenceEvidence(
      { ...draft, quantity: 10 },
      reference,
      "2026-12-01T10:00:12.000Z"
    ),
    /does not match/
  );
  assert.throws(
    () => api.saveManualDraftReferenceEvidence(
      draft,
      reference,
      "not-a-time"
    ),
    /attachment timestamp/
  );

  const [storageKey] = [...store.keys()];
  assert.equal(typeof storageKey, "string");
  const validRaw = store.get(storageKey);
  assert.equal(typeof validRaw, "string");

  failRead = true;
  assert.equal(
    api.readManualDraftReferenceEvidence(draft),
    null,
    "Unreadable optional evidence storage must fail closed without crashing review."
  );
  failRead = false;

  store.set(storageKey, "{");
  assert.equal(api.readManualDraftReferenceEvidence(draft), null);
  store.set(storageKey, JSON.stringify([saved, saved]));
  assert.equal(
    api.readManualDraftReferenceEvidence(draft),
    null,
    "Duplicate sidecar identities must fail closed."
  );
  store.set(storageKey, validRaw);

  failWrite = true;
  assert.throws(
    () => api.saveManualDraftReferenceEvidence(
      draft,
      { ...reference, price: 89 },
      "2026-12-01T10:00:20.000Z"
    )
  );
  failWrite = false;
  assert.deepEqual(
    api.readManualDraftReferenceEvidence(draft),
    saved,
    "A failed evidence write must leave the previous valid sidecar untouched."
  );

  const removed = api.removeManualDraftReferenceEvidence(saved.draftKey);
  assert.deepEqual(removed, []);
  assert.equal(api.readManualDraftReferenceEvidence(draft), null);
  assert.throws(
    () => api.removeManualDraftReferenceEvidence(""),
    /Invalid paper-draft evidence key/
  );

  const manualDraftSource = readFileSync(
    "src/modules/paper-trading/manual-drafts.ts",
    "utf8"
  );
  assert(
    !manualDraftSource.includes("referenceEvidence") &&
      !manualDraftSource.includes("sourceLabel") &&
      !manualDraftSource.includes("policyReference") &&
      !manualDraftSource.includes("lotSize") &&
      !manualDraftSource.includes("tickSize"),
    "Manual draft persistence and portable backup schema must remain independent of transient broker reference evidence."
  );

  console.log(
    "Manual draft broker-reference evidence tests passed: exact contract binding, lot/tick compatibility, descriptive entry-reference comparison, note independence, mismatch rejection, corruption/read failure fail-closed behavior, write-failure preservation, cleanup and backup-schema separation verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
