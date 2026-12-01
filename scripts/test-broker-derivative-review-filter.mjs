import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-derivative-review-filter-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-review-filter.ts",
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
  const filters = require(join(temp, "modules/paper-trading/broker-derivative-review-filter.js"));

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
    note: "Review filter test."
  };

  function closed(index, exitPrice, exitReason, direction, noteText = "") {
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
      notes: noteText ? [{
        id: "note_" + index,
        kind: "review_note",
        note: noteText,
        createdAt: new Date(Date.parse(archivedAt) + 1_000).toISOString()
      }] : []
    };
  }

  const longWin = closed(1, 105, "manual", "long", "Entry discipline was strong.");
  const longLoss = closed(2, 90, "stop_loss", "long");
  const shortWin = closed(3, 80, "target", "short", "Exit timing followed the plan.");
  const shortFlat = closed(4, 100, "manual", "short");
  const entries = [longLoss, shortWin, longWin, shortFlat];

  const defaults = filters.defaultBrokerDerivativeReviewFilter;
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, defaults).map(item => item.id),
    [shortFlat.id, shortWin.id, longLoss.id, longWin.id]
  );

  const withFilter = (patch) => ({ ...defaults, ...patch });

  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ outcome: "win" }))
      .map(item => item.id),
    [shortWin.id, longWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ direction: "short" }))
      .map(item => item.id),
    [shortFlat.id, shortWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ exitReason: "target" }))
      .map(item => item.id),
    [shortWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ notes: "reviewed" }))
      .map(item => item.id),
    [shortWin.id, longWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({
      direction: "short",
      notes: "reviewed"
    })).map(item => item.id),
    [shortWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ query: "discipline" }))
      .map(item => item.id),
    [longWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ query: "25300" }))
      .map(item => item.id),
    [shortWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ sort: "best_net" }))
      .map(item => item.id),
    [shortWin.id, longWin.id, shortFlat.id, longLoss.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ sort: "worst_net" }))
      .map(item => item.id),
    [longLoss.id, shortFlat.id, longWin.id, shortWin.id]
  );

  const tampered = structuredClone(longWin);
  tampered.position.netResultAfterPlanCosts = 999999;
  assert.throws(
    () => filters.filterBrokerDerivativeReviewEntries([tampered], defaults),
    TypeError
  );
  assert.throws(
    () => filters.filterBrokerDerivativeReviewEntries([longWin, longWin], defaults),
    TypeError
  );
  assert.throws(
    () => filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ outcome: "profit" })),
    TypeError
  );
  assert.throws(
    () => filters.filterBrokerDerivativeReviewEntries(entries, withFilter({
      query: "x".repeat(filters.brokerDerivativeReviewQueryLimit + 1)
    })),
    TypeError
  );

  console.log("Broker derivative review filter tests passed: outcome, direction, exit, note state, search, sort, tamper rejection, duplicate rejection and invalid filter rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
