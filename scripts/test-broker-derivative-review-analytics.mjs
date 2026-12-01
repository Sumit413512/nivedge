import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-derivative-review-analytics-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-review-analytics.ts",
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
  const analytics = require(join(temp, "modules/paper-trading/broker-derivative-review-analytics.js"));

  const baseDraft = {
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
    lots: 1,
    entry: 100,
    stop: 90,
    target: 120,
    fees: 0,
    slippagePerUnit: 0,
    note: "Analytics test."
  };

  function closed(index, exitPrice, exitReason, direction = "long", noteCount = 0) {
    const draft = {
      ...baseDraft,
      instrument: "NFO:NIFTY26DEC" + (25000 + index * 100) + "CE",
      symbol: "NIFTY26DEC" + (25000 + index * 100) + "CE",
      instrumentToken: 123456 + index,
      exchangeToken: String(98765 + index),
      strike: 25000 + index * 100,
      direction,
      stop: direction === "long" ? 90 : 110,
      target: direction === "long" ? 120 : 80
    };
    const observed = "2026-12-01T14:0" + index + ":00.000Z";
    const opened = positions.createBrokerDerivativePaperPosition(
      draft,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: 100,
        source: "live_stream",
        observedAt: observed
      },
      Date.parse(observed) + 1_000
    );
    const exitObserved = new Date(Date.parse(observed) + 60_000).toISOString();
    const result = positions.closeBrokerDerivativePaperPosition(
      opened,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: exitPrice,
        source: "live_stream",
        observedAt: exitObserved
      },
      exitReason,
      Date.parse(exitObserved) + 1_000
    );
    const archivedAt = new Date(Date.parse(result.closedAt) + 1_000).toISOString();
    return {
      id: "broker-derivative-journal:" + result.id,
      positionId: result.id,
      archivedAt,
      position: result,
      notes: Array.from({ length: noteCount }, (_, noteIndex) => ({
        id: "note_" + index + "_" + noteIndex,
        kind: "review_note",
        note: "Review note " + (noteIndex + 1) + " for scenario " + index + ".",
        createdAt: new Date(Date.parse(archivedAt) + (noteIndex + 1) * 1_000).toISOString()
      }))
    };
  }

  const win = closed(1, 105, "manual", "long", 1);
  const loss = closed(2, 90, "stop_loss", "long", 0);
  const target = closed(3, 80, "target", "short", 2);
  const entries = [target, loss, win];

  const result = analytics.calculateBrokerDerivativeReviewAnalytics(entries);
  assert.equal(result.total, 3);
  assert.equal(result.wins, 2);
  assert.equal(result.losses, 1);
  assert.equal(result.breakeven, 0);
  assert.equal(result.winRate, 2 / 3);
  assert.equal(result.exitReasons.manual, 1);
  assert.equal(result.exitReasons.stop_loss, 1);
  assert.equal(result.exitReasons.target, 1);
  assert.deepEqual(result.directions.long, { count: 2, netScenario: (5 - 10) * 65 });
  assert.deepEqual(result.directions.short, { count: 1, netScenario: 20 * 65 });
  assert.equal(result.entriesWithNotes, 2);
  assert.equal(result.totalReviewNotes, 3);
  assert.equal(result.reviewNoteCoverage, 2 / 3);
  assert.equal(result.totalNetScenario, (5 - 10 + 20) * 65);
  assert.equal(result.averageNetScenario, ((5 - 10 + 20) * 65) / 3);
  assert.equal(result.bestNetScenario, 20 * 65);
  assert.equal(result.worstNetScenario, -10 * 65);
  assert.equal(result.averageHoldMs, 60_000);
  assert.equal(result.sequence[0].entryId, win.id);
  assert.equal(result.sequence[1].entryId, loss.id);
  assert.equal(result.sequence[2].entryId, target.id);
  assert.equal(result.sequence[0].cumulativeNetScenario, 5 * 65);
  assert.equal(result.sequence[1].cumulativeNetScenario, -5 * 65);
  assert.equal(result.sequence[1].drawdownFromPriorPeak, 10 * 65);
  assert.equal(result.maxSequenceDrawdown, 10 * 65);
  assert.equal(result.sequence[2].cumulativeNetScenario, 15 * 65);

  const empty = analytics.calculateBrokerDerivativeReviewAnalytics([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.winRate, 0);
  assert.equal(empty.maxSequenceDrawdown, 0);
  assert.deepEqual(empty.directions.long, { count: 0, netScenario: 0 });
  assert.deepEqual(empty.directions.short, { count: 0, netScenario: 0 });
  assert.equal(empty.entriesWithNotes, 0);
  assert.equal(empty.totalReviewNotes, 0);
  assert.equal(empty.reviewNoteCoverage, 0);

  const tampered = structuredClone(win);
  tampered.position.netResultAfterPlanCosts = 999999;
  assert.throws(
    () => analytics.calculateBrokerDerivativeReviewAnalytics([tampered]),
    TypeError
  );

  assert.throws(
    () => analytics.calculateBrokerDerivativeReviewAnalytics([win, win]),
    TypeError
  );

  console.log("Broker derivative review analytics tests passed: outcome classification, direction/exit mix, note coverage, average/best/worst result, holding time, chronological cumulative sequence, drawdown and tamper rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
