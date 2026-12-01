import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-derivative-risk-review-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-risk-normalized-review.ts",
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
  const review = require(join(temp, "modules/paper-trading/broker-derivative-risk-normalized-review.js"));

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
    lotSize: 50,
    instrumentType: "CE",
    segment: "NFO-OPT",
    metadataRetrievedAt: "2026-12-01T08:30:00.000Z",
    direction: "long",
    lots: 1,
    entry: 100,
    stop: 90,
    target: 120,
    fees: 20,
    slippagePerUnit: 0.1,
    note: "Risk normalized review test."
  };

  function closed(index, {
    direction = "long",
    intendedEntry = 100,
    simulatedEntry = 100,
    stop = direction === "long" ? 90 : 110,
    target = direction === "long" ? 120 : 80,
    exitPrice,
    exitReason
  }) {
    const strike = 25000 + index * 100;
    const draft = {
      ...baseDraft,
      instrument: "NFO:NIFTY26DEC" + strike + "CE",
      symbol: "NIFTY26DEC" + strike + "CE",
      instrumentToken: 123456 + index,
      exchangeToken: String(98765 + index),
      strike,
      direction,
      entry: intendedEntry,
      stop,
      target
    };
    const openedAt = "2026-12-01T14:0" + index + ":00.000Z";
    const opened = positions.createBrokerDerivativePaperPosition(
      draft,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: simulatedEntry,
        source: "live_stream",
        observedAt: openedAt
      },
      Date.parse(openedAt) + 1_000
    );
    const exitObserved = new Date(Date.parse(openedAt) + 60_000).toISOString();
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
    return {
      id: "broker-derivative-journal:" + result.id,
      positionId: result.id,
      archivedAt: new Date(Date.parse(result.closedAt) + 1_000).toISOString(),
      position: result,
      notes: []
    };
  }

  const longWin = closed(1, {
    direction: "long",
    intendedEntry: 100,
    simulatedEntry: 101,
    stop: 90,
    target: 120,
    exitPrice: 111,
    exitReason: "manual"
  });
  const longLoss = closed(2, {
    direction: "long",
    intendedEntry: 100,
    simulatedEntry: 100,
    stop: 90,
    target: 120,
    exitPrice: 90,
    exitReason: "stop_loss"
  });
  const shortWin = closed(3, {
    direction: "short",
    intendedEntry: 100,
    simulatedEntry: 99,
    stop: 110,
    target: 80,
    exitPrice: 80,
    exitReason: "target"
  });

  const longWinRisk = review.calculateBrokerDerivativeRiskNormalizedEntry(longWin);
  assert.equal(longWinRisk.riskAtSimulatedEntry, 575);
  assert.equal(longWinRisk.netR, 475 / 575);
  assert.equal(longWinRisk.targetR, 925 / 575);
  assert.equal(longWinRisk.absoluteEntryDeviationTicks, 20);
  assert.equal(longWinRisk.adverseEntryDeviationTicks, 20);

  const shortWinRisk = review.calculateBrokerDerivativeRiskNormalizedEntry(shortWin);
  assert.equal(shortWinRisk.riskAtSimulatedEntry, 575);
  assert.equal(shortWinRisk.netR, 925 / 575);
  assert.equal(shortWinRisk.targetR, 925 / 575);
  assert.equal(shortWinRisk.absoluteEntryDeviationTicks, 20);
  assert.equal(shortWinRisk.adverseEntryDeviationTicks, 20);

  const aggregate = review.calculateBrokerDerivativeRiskNormalizedReview([
    longWin, longLoss, shortWin
  ]);
  assert.equal(aggregate.total, 3);
  assert.equal(aggregate.totalRiskAtSimulatedEntry, 575 + 525 + 575);
  assert.equal(aggregate.averageRiskAtSimulatedEntry, (575 + 525 + 575) / 3);
  assert.equal(
    aggregate.averageNetR,
    ((475 / 575) + (-525 / 525) + (925 / 575)) / 3
  );
  assert.equal(aggregate.bestNetR, 925 / 575);
  assert.equal(aggregate.worstNetR, -1);
  assert.equal(aggregate.profitFactor, (475 + 925) / 525);
  assert.equal(aggregate.targetDefinedCount, 3);
  assert.equal(
    aggregate.averageTargetR,
    ((925 / 575) + (975 / 525) + (925 / 575)) / 3
  );
  assert.equal(aggregate.averageAbsoluteEntryDeviationTicks, 40 / 3);
  assert.equal(aggregate.averageAdverseEntryDeviationTicks, 40 / 3);

  const noTarget = closed(4, {
    direction: "long",
    intendedEntry: 100,
    simulatedEntry: 100,
    stop: 90,
    target: null,
    exitPrice: 102,
    exitReason: "manual"
  });
  const noTargetEntry = review.calculateBrokerDerivativeRiskNormalizedEntry(noTarget);
  assert.equal(noTargetEntry.targetR, null);
  const noTargetAggregate = review.calculateBrokerDerivativeRiskNormalizedReview([noTarget]);
  assert.equal(noTargetAggregate.averageTargetR, null);
  assert.equal(noTargetAggregate.profitFactor, null);

  const empty = review.calculateBrokerDerivativeRiskNormalizedReview([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.averageNetR, 0);
  assert.equal(empty.profitFactor, null);
  assert.equal(empty.averageTargetR, null);

  const tampered = structuredClone(longWin);
  tampered.position.netResultAfterPlanCosts = 999999;
  assert.throws(
    () => review.calculateBrokerDerivativeRiskNormalizedReview([tampered]),
    TypeError
  );
  assert.throws(
    () => review.calculateBrokerDerivativeRiskNormalizedReview([longWin, longWin]),
    TypeError
  );

  console.log("Broker derivative risk-normalized review tests passed: simulated-entry risk, net R, target R, entry deviation, aggregate expectancy, profit factor, empty state, tamper rejection and duplicate rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
