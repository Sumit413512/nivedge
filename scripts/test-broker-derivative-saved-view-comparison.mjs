import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-saved-view-peer-comparison-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-saved-view-comparison.ts",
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
  const positions = require(join(
    temp,
    "modules/paper-trading/broker-derivative-paper-positions.js"
  ));
  const filters = require(join(
    temp,
    "modules/paper-trading/broker-derivative-review-filter.js"
  ));
  const comparison = require(join(
    temp,
    "modules/paper-trading/broker-derivative-saved-view-comparison.js"
  ));

  function closed(index, {
    direction = "long",
    instrumentType = "CE",
    simulatedEntry = 100,
    exitPrice = 105,
    exitReason = "manual",
    note = ""
  } = {}) {
    const strike = 25000 + index * 100;
    const symbol = "NIFTY26DEC" + strike + instrumentType;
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
      instrumentType,
      segment: "NFO-OPT",
      metadataRetrievedAt: "2026-12-01T08:30:00.000Z",
      direction,
      lots: 1,
      entry: 100,
      stop: direction === "long" ? 90 : 110,
      target: direction === "long" ? 120 : 80,
      fees: 0,
      slippagePerUnit: 0,
      note: "Saved-view peer comparison test."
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

  function preset(id, name, filter, createdAt) {
    return { id, name, filter, createdAt };
  }

  const longWin = closed(1, {
    direction: "long",
    instrumentType: "CE",
    simulatedEntry: 101,
    exitPrice: 106,
    note: "Private winner review text."
  });
  const longLoss = closed(2, {
    direction: "long",
    instrumentType: "CE",
    exitPrice: 90,
    exitReason: "stop_loss"
  });
  const shortWin = closed(3, {
    direction: "short",
    instrumentType: "PE",
    simulatedEntry: 99,
    exitPrice: 80,
    exitReason: "target",
    note: "Private target review text."
  });
  const shortLoss = closed(4, {
    direction: "short",
    instrumentType: "PE",
    exitPrice: 115,
    exitReason: "manual"
  });
  const entries = [longWin, longLoss, shortWin, shortLoss];

  const longView = preset(
    "view_long",
    "Long contracts",
    { ...filters.defaultBrokerDerivativeReviewFilter, direction: "long" },
    "2026-12-01T15:00:00.000Z"
  );
  const winnersView = preset(
    "view_winners",
    "Winners",
    { ...filters.defaultBrokerDerivativeReviewFilter, outcome: "win" },
    "2026-12-01T15:01:00.000Z"
  );

  const result = comparison.calculateBrokerDerivativeSavedViewComparison(
    entries,
    longView,
    winnersView
  );

  assert.equal(result.left.preset.name, "Long contracts");
  assert.equal(result.right.preset.name, "Winners");
  assert.equal(result.left.metrics.total, 2);
  assert.equal(result.right.metrics.total, 2);
  assert.equal(result.left.metrics.winRate, 0.5);
  assert.equal(result.right.metrics.winRate, 1);
  assert.equal(result.delta.winRate, 0.5);
  assert.equal(result.overlap.shared, 1);
  assert.equal(result.overlap.leftOnly, 1);
  assert.equal(result.overlap.rightOnly, 1);
  assert.equal(result.overlap.union, 3);
  assert.equal(result.overlap.overlapRate, 1 / 3);
  assert.equal(result.overlap.identicalPopulation, false);
  assert(Number.isFinite(result.delta.averageNetR));
  assert(Number.isFinite(result.delta.averageHoldMs));
  assert(Number.isFinite(result.delta.reviewCoverage));
  assert(Number.isFinite(result.delta.averageAdverseEntryDeviationTicks));
  assert(
    !JSON.stringify(result).includes("Private winner review text"),
    "Peer comparison output must not expose review-note text."
  );

  const allNewest = preset(
    "view_all_newest",
    "All newest",
    filters.defaultBrokerDerivativeReviewFilter,
    "2026-12-01T15:02:00.000Z"
  );
  const allOldest = preset(
    "view_all_oldest",
    "All oldest",
    { ...filters.defaultBrokerDerivativeReviewFilter, sort: "oldest" },
    "2026-12-01T15:03:00.000Z"
  );
  const identical = comparison.calculateBrokerDerivativeSavedViewComparison(
    entries,
    allNewest,
    allOldest
  );
  assert.equal(identical.overlap.identicalPopulation, true);
  assert.equal(identical.overlap.shared, 4);
  assert.equal(identical.overlap.overlapRate, 1);
  assert.equal(identical.delta.winRate, 0);

  const emptyView = preset(
    "view_empty",
    "Futures only",
    { ...filters.defaultBrokerDerivativeReviewFilter, instrumentType: "FUT" },
    "2026-12-01T15:04:00.000Z"
  );
  const empty = comparison.calculateBrokerDerivativeSavedViewComparison(
    entries,
    longView,
    emptyView
  );
  assert.equal(empty.right.metrics.total, 0);
  assert.equal(empty.delta.winRate, null);
  assert.equal(empty.delta.averageNetR, null);

  assert.throws(
    () => comparison.calculateBrokerDerivativeSavedViewComparison(
      entries,
      longView,
      longView
    ),
    RangeError
  );

  const queryLeak = {
    ...winnersView,
    id: "view_query_leak",
    filter: {
      ...winnersView.filter,
      query: "private review phrase"
    }
  };
  assert.throws(
    () => comparison.calculateBrokerDerivativeSavedViewComparison(
      entries,
      longView,
      queryLeak
    ),
    TypeError
  );

  assert.throws(
    () => comparison.calculateBrokerDerivativeSavedViewComparison(
      [longWin, longWin],
      longView,
      winnersView
    ),
    TypeError
  );

  console.log(
    "Derivative saved-view peer comparison tests passed: validated structural-filter presets, peer populations, overlap accounting, descriptive right-minus-left deltas, identical/empty populations, free-text preset rejection, note-text non-exposure and duplicate-entry rejection verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
