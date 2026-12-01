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

  function closed(index, {
    exchange = "NFO",
    instrumentType = "CE",
    direction = "long",
    exitPrice = direction === "long" ? 105 : 95,
    exitReason = "manual",
    noteText = "",
    openedObserved = "2026-12-01T14:00:00.000Z",
    name = exchange === "BFO" ? "SENSEX" : "NIFTY"
  } = {}) {
    const strike = instrumentType === "FUT" ? null : 25000 + index * 100;
    const suffix = instrumentType === "FUT"
      ? "FUT"
      : String(strike) + instrumentType;
    const symbol = name + "26DEC" + suffix;
    const draft = {
      exchange,
      instrument: exchange + ":" + symbol,
      symbol,
      instrumentToken: 123456 + index,
      exchangeToken: String(98765 + index),
      name,
      expiry: "2026-12-31",
      strike,
      tickSize: 0.05,
      lotSize: exchange === "BFO" ? 20 : 65,
      instrumentType,
      segment: exchange + "-" + (instrumentType === "FUT" ? "FUT" : "OPT"),
      metadataRetrievedAt: "2026-12-01T08:30:00.000Z",
      direction,
      lots: 1,
      entry: 100,
      stop: direction === "long" ? 90 : 110,
      target: direction === "long" ? 120 : 80,
      fees: 0,
      slippagePerUnit: 0,
      note: "Review filter test."
    };
    const opened = positions.createBrokerDerivativePaperPosition(
      draft,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: 100,
        source: "live_stream",
        observedAt: openedObserved
      },
      Date.parse(openedObserved) + 1_000
    );
    const exitObserved = new Date(Date.parse(openedObserved) + 60_000).toISOString();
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

  const longWin = closed(1, {
    openedObserved: "2026-12-01T14:01:00.000Z",
    exitPrice: 105,
    noteText: "Entry discipline was strong."
  });
  const longLoss = closed(2, {
    openedObserved: "2026-12-01T14:02:00.000Z",
    exitPrice: 90,
    exitReason: "stop_loss"
  });
  const shortWin = closed(3, {
    openedObserved: "2026-12-01T14:03:00.000Z",
    direction: "short",
    exitPrice: 80,
    exitReason: "target",
    noteText: "Exit timing followed the plan."
  });
  const shortFlat = closed(4, {
    openedObserved: "2026-12-01T14:04:00.000Z",
    direction: "short",
    exitPrice: 100
  });
  const bfoPut = closed(5, {
    exchange: "BFO",
    instrumentType: "PE",
    direction: "short",
    openedObserved: "2026-12-01T18:28:00.000Z",
    exitPrice: 95,
    noteText: "BFO put reviewed."
  });
  const nfoFuture = closed(6, {
    instrumentType: "FUT",
    openedObserved: "2026-12-01T18:30:00.000Z",
    exitPrice: 106,
    noteText: "Futures review on India date Dec 2."
  });
  const bfoCallDec3 = closed(7, {
    exchange: "BFO",
    instrumentType: "CE",
    openedObserved: "2026-12-02T18:30:00.000Z",
    exitPrice: 104
  });
  const entries = [
    longLoss,
    shortWin,
    bfoPut,
    nfoFuture,
    longWin,
    bfoCallDec3,
    shortFlat
  ];

  const defaults = filters.defaultBrokerDerivativeReviewFilter;
  assert.equal(defaults.exchange, "all");
  assert.equal(defaults.instrumentType, "all");
  assert.equal(defaults.closedFrom, "");
  assert.equal(defaults.closedTo, "");
  assert.equal(filters.brokerDerivativeReviewMarketTimeZone, "Asia/Kolkata");

  const withFilter = (patch) => ({ ...defaults, ...patch });

  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ outcome: "win" }))
      .map(item => item.id),
    [bfoCallDec3.id, nfoFuture.id, bfoPut.id, shortWin.id, longWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ direction: "short" }))
      .map(item => item.id),
    [bfoPut.id, shortFlat.id, shortWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ exitReason: "target" }))
      .map(item => item.id),
    [shortWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ notes: "reviewed" }))
      .map(item => item.id),
    [nfoFuture.id, bfoPut.id, shortWin.id, longWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ exchange: "BFO" }))
      .map(item => item.id),
    [bfoCallDec3.id, bfoPut.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ instrumentType: "PE" }))
      .map(item => item.id),
    [bfoPut.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ instrumentType: "FUT" }))
      .map(item => item.id),
    [nfoFuture.id]
  );

  // 2026-12-02 in Asia/Kolkata begins at 2026-12-01T18:30:00Z.
  // bfoPut closes just before that boundary; nfoFuture closes just after it.
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({
      closedFrom: "2026-12-02",
      closedTo: "2026-12-02"
    })).map(item => item.id),
    [nfoFuture.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({
      closedFrom: "2026-12-01",
      closedTo: "2026-12-01"
    })).map(item => item.id),
    [bfoPut.id, shortFlat.id, shortWin.id, longLoss.id, longWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({
      closedFrom: "2026-12-03"
    })).map(item => item.id),
    [bfoCallDec3.id]
  );

  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({
      exchange: "BFO",
      instrumentType: "PE",
      direction: "short",
      notes: "reviewed",
      closedTo: "2026-12-01"
    })).map(item => item.id),
    [bfoPut.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ query: "discipline" }))
      .map(item => item.id),
    [longWin.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(entries, withFilter({ query: "fut" }))
      .map(item => item.id),
    [nfoFuture.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(
      [longLoss, shortWin, longWin, shortFlat],
      withFilter({ sort: "best_net" })
    ).map(item => item.id),
    [shortWin.id, longWin.id, shortFlat.id, longLoss.id]
  );
  assert.deepEqual(
    filters.filterBrokerDerivativeReviewEntries(
      [longLoss, shortWin, longWin, shortFlat],
      withFilter({ sort: "worst_net" })
    ).map(item => item.id),
    [longLoss.id, shortFlat.id, longWin.id, shortWin.id]
  );

  const parsed = filters.parseBrokerDerivativeReviewFilter(withFilter({
    query: "  nifty  ",
    exchange: "NFO",
    instrumentType: "FUT",
    closedFrom: "2026-12-02",
    closedTo: "2026-12-03"
  }));
  assert.equal(parsed.query, "nifty");
  assert.equal(parsed.exchange, "NFO");
  assert.equal(parsed.instrumentType, "FUT");
  assert.equal(parsed.closedFrom, "2026-12-02");
  assert.equal(parsed.closedTo, "2026-12-03");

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
  for (const badPatch of [
    { outcome: "profit" },
    { exchange: "NSE" },
    { instrumentType: "INDEX" },
    { closedFrom: "2026/12/01" },
    { closedFrom: "2026-02-30" },
    { closedTo: "not-a-date" }
  ]) {
    assert.throws(
      () => filters.filterBrokerDerivativeReviewEntries(entries, withFilter(badPatch)),
      TypeError
    );
  }
  assert.throws(
    () => filters.filterBrokerDerivativeReviewEntries(entries, withFilter({
      closedFrom: "2026-12-03",
      closedTo: "2026-12-02"
    })),
    RangeError
  );
  assert.throws(
    () => filters.filterBrokerDerivativeReviewEntries(entries, withFilter({
      query: "x".repeat(filters.brokerDerivativeReviewQueryLimit + 1)
    })),
    TypeError
  );

  console.log("Broker derivative review filter tests passed: outcome/direction/exit/note filters, exact NFO/BFO and CE/PE/FUT scope, Asia/Kolkata inclusive closed-date ranges, search, sort, combined filters, tamper/duplicate rejection and invalid/inverted scope rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
