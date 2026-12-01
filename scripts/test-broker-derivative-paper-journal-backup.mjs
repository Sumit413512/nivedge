import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-derivative-journal-backup-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-paper-journal-backup.ts",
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
  const positions = require(join(temp, "modules/paper-trading/broker-derivative-paper-positions.js"));
  const journal = require(join(temp, "modules/paper-trading/broker-derivative-paper-journal.js"));
  const backup = require(join(temp, "modules/paper-trading/broker-derivative-paper-journal-backup.js"));

  const draft = {
    exchange: "NFO",
    instrument: "NFO:NIFTY26DEC25000CE",
    symbol: "NIFTY26DEC25000CE",
    instrumentToken: 123456,
    exchangeToken: "98765",
    name: "NIFTY",
    expiry: "2026-12-31",
    strike: 25000,
    tickSize: 0.05,
    lotSize: 65,
    instrumentType: "CE",
    segment: "NFO-OPT",
    metadataRetrievedAt: "2026-12-01T08:30:00.000Z",
    direction: "long",
    lots: 2,
    entry: 100,
    stop: 90,
    target: 120,
    fees: 10,
    slippagePerUnit: 0.1,
    note: "Portable review backup test."
  };
  const mark = {
    instrument: draft.instrument,
    instrumentToken: draft.instrumentToken,
    lastPrice: 102,
    source: "live_stream",
    observedAt: "2026-12-01T14:00:10.000Z"
  };
  const opened = positions.createBrokerDerivativePaperPosition(
    draft,
    mark,
    Date.parse("2026-12-01T14:00:20.000Z")
  );
  const closed = positions.closeBrokerDerivativePaperPosition(
    opened,
    { ...mark, lastPrice: 107, observedAt: "2026-12-01T14:00:22.000Z" },
    "manual",
    Date.parse("2026-12-01T14:00:23.000Z")
  );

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

  const archived = journal.archiveBrokerDerivativePaperPosition(
    closed,
    Date.parse("2026-12-01T14:00:24.000Z")
  );
  journal.appendBrokerDerivativePaperJournalNote(
    archived.entry.id,
    "review_1",
    "Keep the verified-entry discipline.",
    Date.parse("2026-12-01T14:00:25.000Z")
  );

  const exported = backup.createBrokerDerivativePaperJournalBackup(
    Date.parse("2026-12-01T14:00:30.000Z")
  );
  const decoded = JSON.parse(exported);
  assert.equal(decoded.format, "nivedge-broker-derivative-paper-journal-backup");
  assert.equal(decoded.version, 1);
  assert.equal(decoded.entries.length, 1);
  assert.equal(decoded.entries[0].notes.length, 1);

  stored = null;
  const restored = backup.importBrokerDerivativePaperJournalBackup(exported);
  assert.equal(restored.addedEntries, 1);
  assert.equal(restored.mergedNotes, 0);
  assert.equal(restored.entries.length, 1);
  assert.equal(restored.entries[0].position.netResultAfterPlanCosts, 627);

  const writesBeforeReplay = writes;
  const replay = backup.importBrokerDerivativePaperJournalBackup(exported);
  assert.equal(replay.addedEntries, 0);
  assert.equal(replay.mergedNotes, 0);
  assert.equal(replay.unchangedEntries, 1);
  assert.equal(writes, writesBeforeReplay + 1);

  journal.appendBrokerDerivativePaperJournalNote(
    archived.entry.id,
    "local_2",
    "Local note stays when another backup is merged.",
    Date.parse("2026-12-01T14:00:31.000Z")
  );
  const remote = JSON.parse(exported);
  remote.entries[0].notes.push({
    id: "remote_3",
    kind: "review_note",
    note: "Remote note merges without overwriting local review.",
    createdAt: "2026-12-01T14:00:32.000Z"
  });
  const merged = backup.importBrokerDerivativePaperJournalBackup(JSON.stringify(remote));
  assert.equal(merged.addedEntries, 0);
  assert.equal(merged.mergedNotes, 1);
  assert.deepEqual(
    merged.entries[0].notes.map(note => note.id),
    ["review_1", "local_2", "remote_3"]
  );

  const conflict = JSON.parse(exported);
  conflict.entries[0].notes[0].note = "Conflicting reuse";
  assert.throws(
    () => backup.importBrokerDerivativePaperJournalBackup(JSON.stringify(conflict)),
    TypeError
  );

  const tampered = JSON.parse(exported);
  tampered.entries[0].position.netResultAfterPlanCosts = 999999;
  assert.throws(
    () => backup.importBrokerDerivativePaperJournalBackup(JSON.stringify(tampered)),
    TypeError
  );

  const impossibleNoteChronology = JSON.parse(exported);
  impossibleNoteChronology.entries[0].notes[0].createdAt = "2026-12-01T14:00:00.000Z";
  assert.throws(
    () => backup.importBrokerDerivativePaperJournalBackup(JSON.stringify(impossibleNoteChronology)),
    TypeError
  );

  const duplicate = JSON.parse(exported);
  duplicate.entries.push(duplicate.entries[0]);
  assert.throws(
    () => backup.importBrokerDerivativePaperJournalBackup(JSON.stringify(duplicate)),
    TypeError
  );

  assert.throws(
    () => backup.importBrokerDerivativePaperJournalBackup("{not-json"),
    TypeError
  );
  assert.throws(
    () => backup.createBrokerDerivativePaperJournalBackup(-1),
    RangeError
  );

  console.log("Broker derivative review backup tests passed: versioned full-scope export, strict restore validation, idempotent replay, note merge, conflict rejection and tampered-result rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
