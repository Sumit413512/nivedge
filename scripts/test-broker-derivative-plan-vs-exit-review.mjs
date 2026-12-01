import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-derivative-plan-vs-exit-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-plan-vs-exit-review.ts",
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
  const review = require(join(temp, "modules/paper-trading/broker-derivative-plan-vs-exit-review.js"));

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
    note: "Plan-vs-exit test."
  };

  function closed(index, direction, entryPrice, exitPrice, exitReason, note = "", target = direction === "long" ? 120 : 80) {
    const strike = 25000 + index * 100;
    const draft = {
      ...baseDraft,
      instrument: "NFO:NIFTY26DEC" + strike + "CE",
      symbol: "NIFTY26DEC" + strike + "CE",
      instrumentToken: 123456 + index,
      exchangeToken: String(98765 + index),
      strike,
      direction,
      stop: direction === "long" ? 90 : 110,
      target
    };
    const observedAt = "2026-12-01T14:0" + index + ":00.000Z";
    const opened = positions.createBrokerDerivativePaperPosition(
      draft,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: entryPrice,
        source: "live_stream",
        observedAt
      },
      Date.parse(observedAt) + 1_000
    );
    const exitObservedAt = new Date(Date.parse(observedAt) + 60_000).toISOString();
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
    const archivedAt = new Date(Date.parse(result.closedAt) + 1_000).toISOString();
    return {
      id: "broker-derivative-journal:" + result.id,
      positionId: result.id,
      archivedAt,
      position: result,
      notes: note ? [{
        id: "note_" + index,
        kind: "review_note",
        note,
        createdAt: new Date(Date.parse(archivedAt) + 1_000).toISOString()
      }] : []
    };
  }

  const targetExit = closed(1, "long", 100.1, 120, "target", "Target boundary review.");
  const stopExit = closed(2, "long", 99.9, 90, "stop_loss");
  const manualInside = closed(3, "long", 100, 105, "manual", "Manual inside-plan review.");
  const manualAfterStop = closed(4, "short", 99.9, 115, "manual");
  const manualAfterTarget = closed(5, "short", 100.1, 75, "manual", "Manual beyond target review.");
  const noTargetInside = closed(6, "long", 100, 108, "manual", "", null);

  assert.equal(review.classifyBrokerDerivativePlanExitPattern(targetExit), "target_boundary_exit");
  assert.equal(review.classifyBrokerDerivativePlanExitPattern(stopExit), "stop_boundary_exit");
  assert.equal(review.classifyBrokerDerivativePlanExitPattern(manualInside), "manual_inside_plan");
  assert.equal(review.classifyBrokerDerivativePlanExitPattern(manualAfterStop), "manual_after_stop_boundary");
  assert.equal(review.classifyBrokerDerivativePlanExitPattern(manualAfterTarget), "manual_after_target_boundary");
  assert.equal(review.classifyBrokerDerivativePlanExitPattern(noTargetInside), "manual_inside_plan");

  const entries = [
    manualInside,
    targetExit,
    manualAfterTarget,
    stopExit,
    manualAfterStop,
    noTargetInside
  ];
  const result = review.calculateBrokerDerivativePlanVsExitReview(entries);

  assert.equal(result.total, 6);
  assert.equal(result.manualCount, 4);
  assert.equal(result.stopBoundaryExitCount, 1);
  assert.equal(result.targetBoundaryExitCount, 1);
  assert.equal(result.manualInsidePlanCount, 2);
  assert.equal(result.manualAfterStopBoundaryCount, 1);
  assert.equal(result.manualAfterTargetBoundaryCount, 1);
  assert.equal(result.manualInsidePlanRate, 0.5);
  assert.equal(result.manualCrossedSavedBoundaryRate, 0.5);
  assert.equal(result.targetDefinedCount, 5);
  assert.equal(result.entriesWithNotes, 3);
  assert.equal(result.reviewCoverage, 0.5);
  assert(Number.isFinite(result.averageAbsoluteEntryDeviationTicks));
  assert(Number.isFinite(result.averageAdverseEntryDeviationTicks));
  assert(Number.isFinite(result.averageNetR));
  assert.equal(result.entries.length, 6);
  assert.equal(result.entries[0].symbol, noTargetInside.position.draft.symbol);

  const empty = review.calculateBrokerDerivativePlanVsExitReview([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.manualInsidePlanRate, 0);
  assert.equal(empty.manualCrossedSavedBoundaryRate, 0);
  assert.deepEqual(empty.entries, []);

  const tampered = structuredClone(manualInside);
  tampered.position.netResultAfterPlanCosts = 999999;
  assert.throws(
    () => review.calculateBrokerDerivativePlanVsExitReview([tampered]),
    TypeError
  );
  assert.throws(
    () => review.calculateBrokerDerivativePlanVsExitReview([manualInside, manualInside]),
    TypeError
  );
  assert.throws(
    () => review.classifyBrokerDerivativePlanExitPattern(tampered),
    TypeError
  );

  console.log("Broker derivative plan-vs-exit review tests passed: saved-boundary exits, manual inside/beyond-boundary classification, target-null behavior, entry deviation/R reuse, review coverage, chronology, tamper rejection and duplicate rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
