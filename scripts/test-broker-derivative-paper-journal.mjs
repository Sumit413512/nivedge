import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-broker-derivative-journal-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-paper-journal.ts",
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
    note: "Durable review journal test."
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

  assert.throws(
    () => journal.archiveBrokerDerivativePaperPosition(opened, Date.parse("2026-12-01T14:00:24.000Z")),
    TypeError
  );

  const archived = journal.archiveBrokerDerivativePaperPosition(
    closed,
    Date.parse("2026-12-01T14:00:24.000Z")
  );
  assert.equal(archived.status, "archived");
  assert.equal(archived.entry.position.status, "closed");
  assert.equal(archived.entry.position.netResultAfterPlanCosts, 627);
  assert.equal(journal.readBrokerDerivativePaperJournal().length, 1);

  const writesAfterArchive = writes;
  const replay = journal.archiveBrokerDerivativePaperPosition(
    closed,
    Date.parse("2026-12-01T14:00:25.000Z")
  );
  assert.equal(replay.status, "already_archived");
  assert.equal(writes, writesAfterArchive);

  const noted = journal.appendBrokerDerivativePaperJournalNote(
    archived.entry.id,
    "review_1",
    "Entry discipline was correct; review exit timing.",
    Date.parse("2026-12-01T14:00:26.000Z")
  );
  assert.equal(noted.status, "appended");
  assert.equal(noted.entry.notes.length, 1);
  assert.equal(journal.readBrokerDerivativePaperJournal()[0].notes[0].kind, "review_note");

  const noteReplayWrites = writes;
  const noteReplay = journal.appendBrokerDerivativePaperJournalNote(
    archived.entry.id,
    "review_1",
    "Entry discipline was correct; review exit timing.",
    Date.parse("2026-12-01T14:00:27.000Z")
  );
  assert.equal(noteReplay.status, "already_applied");
  assert.equal(writes, noteReplayWrites);

  assert.throws(
    () => journal.appendBrokerDerivativePaperJournalNote(
      archived.entry.id,
      "review_1",
      "Different content under the same note identity.",
      Date.parse("2026-12-01T14:00:28.000Z")
    ),
    TypeError
  );

  const validStored = stored;
  const tampered = JSON.parse(validStored);
  tampered[0].position.netResultAfterPlanCosts = 999999;
  stored = JSON.stringify(tampered);
  assert.deepEqual(journal.readBrokerDerivativePaperJournal(), []);

  stored = validStored;
  assert.equal(journal.readBrokerDerivativePaperJournal()[0].positionId, closed.id);

  console.log("Broker derivative durable review journal tests passed: explicit closed-result archive, cross-session local storage read, idempotency, append-only notes and tampered-result rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
