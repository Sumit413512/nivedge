import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-review-scope-comparison-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-review-scope-comparison.ts",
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
  const comparison = require(join(temp, "modules/paper-trading/broker-derivative-review-scope-comparison.js"));

  function closed(index, {
    direction = "long",
    simulatedEntry = 100,
    exitPrice = 105,
    exitReason = "manual",
    note = ""
  } = {}) {
    const strike = 25000 + index * 100;
    const symbol = "NIFTY26DEC" + strike + "CE";
    const draft = {
      exchange: "NFO",
      instrument: "NFO:" + symbol,
      symbol,
      instrumentToken: 500000 + index,
      exchangeToken: String(700000 + index),
      name: "NIFTY",
      expiry: "2026-12-31",
      strike,
      tickSize: 0.05,
      lotSize: 65,
      instrumentType: "CE",
      segment: "NFO-OPT",
      metadataRetrievedAt: "2026-12-01T08:30:00.000Z",
      direction,
      lots: 1,
      entry: 100,
      stop: direction === "long" ? 90 : 110,
      target: direction === "long" ? 120 : 80,
      fees: 0,
      slippagePerUnit: 0,
      note: "Scope comparison test."
    };
    const observedAt = "2026-12-01T14:0" + index + ":00.000Z";
    const opened = positions.createBrokerDerivativePaperPosition(
      draft,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: simulatedEntry,
        source: "live_stream",
        observedAt
      },
      Date.parse(observedAt) + 1_000
    );
    const exitObservedAt =
      new Date(Date.parse(observedAt) + 60_000).toISOString();
    const result = positions.closeBrokerDerivativePaperPosition(
      opened,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: exitPrice,
        source: "live_stream",
        observedAt: exitObservedAt
      },
      exitReason,
      Date.parse(exitObservedAt) + 1_000
    );
    const archivedAt =
      new Date(Date.parse(result.closedAt) + 1_000).toISOString();
    return {
      id: "broker-derivative-journal:" + result.id,
      positionId: result.id,
      archivedAt,
      position: result,
      notes: note ? [{
        id: "note_" + index,
        kind: "review_note",
        note,
        createdAt:
          new Date(Date.parse(archivedAt) + 1_000).toISOString()
      }] : []
    };
  }

  const winReviewed = closed(1, {
    simulatedEntry: 101,
    exitPrice: 106,
    note: "Reviewed winner."
  });
  const loss = closed(2, {
    exitPrice: 90,
    exitReason: "stop_loss"
  });
  const shortTarget = closed(3, {
    direction: "short",
    simulatedEntry: 99,
    exitPrice: 80,
    exitReason: "target",
    note: "Reviewed target."
  });
  const manualBeyondStop = closed(4, {
    direction: "short",
    exitPrice: 115,
    exitReason: "manual"
  });

  const baseline = [winReviewed, loss, shortTarget, manualBeyondStop];
  const selected = [winReviewed, shortTarget];

  const result =
    comparison.calculateBrokerDerivativeReviewScopeComparison(
      baseline,
      selected
    );

  assert.equal(result.baseline.total, 4);
  assert.equal(result.selected.total, 2);
  assert.equal(result.selectedShare, 0.5);
  assert.equal(result.identicalPopulation, false);
  assert.equal(result.baseline.winRate, 0.5);
  assert.equal(result.selected.winRate, 1);
  assert.equal(result.delta.winRate, 0.5);
  assert.equal(result.baseline.reviewCoverage, 0.5);
  assert.equal(result.selected.reviewCoverage, 1);
  assert.equal(result.delta.reviewCoverage, 0.5);
  assert.equal(result.baseline.manualCrossedSavedBoundaryRate, 0.5);
  assert.equal(result.selected.manualCrossedSavedBoundaryRate, 0);
  assert.equal(result.delta.manualCrossedSavedBoundaryRate, -0.5);
  assert(Number.isFinite(result.baseline.averageNetR));
  assert(Number.isFinite(result.selected.averageNetR));
  assert(Number.isFinite(result.delta.averageNetR));
  assert(Number.isFinite(result.delta.averageHoldMs));
  assert(Number.isFinite(result.delta.averageAbsoluteEntryDeviationTicks));
  assert(Number.isFinite(result.delta.averageAdverseEntryDeviationTicks));

  const identical =
    comparison.calculateBrokerDerivativeReviewScopeComparison(
      baseline,
      baseline
    );
  assert.equal(identical.identicalPopulation, true);
  assert.equal(identical.selectedShare, 1);
  assert.equal(identical.delta.winRate, 0);
  assert.equal(identical.delta.averageNetR, 0);

  const empty =
    comparison.calculateBrokerDerivativeReviewScopeComparison(
      baseline,
      []
    );
  assert.equal(empty.selected.total, 0);
  assert.equal(empty.selectedShare, 0);
  assert.equal(empty.delta.winRate, null);
  assert.equal(empty.delta.averageNetR, null);

  const outside = closed(5, { exitPrice: 107 });
  assert.throws(
    () => comparison.calculateBrokerDerivativeReviewScopeComparison(
      baseline,
      [outside]
    ),
    RangeError
  );

  const conflict = structuredClone(winReviewed);
  conflict.notes[0].note = "Conflicting selected snapshot.";
  assert.throws(
    () => comparison.calculateBrokerDerivativeReviewScopeComparison(
      baseline,
      [conflict]
    ),
    TypeError
  );
  assert.throws(
    () => comparison.calculateBrokerDerivativeReviewScopeComparison(
      [winReviewed, winReviewed],
      [winReviewed]
    ),
    TypeError
  );

  console.log("Broker derivative review scope comparison tests passed: exact subset binding, normalized metrics, descriptive deltas, empty/identical populations, out-of-scope rejection, snapshot-conflict rejection and duplicate rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
