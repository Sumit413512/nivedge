import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-derivative-review-cohorts-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-review-cohorts.ts",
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
  const cohorts = require(join(temp, "modules/paper-trading/broker-derivative-review-cohorts.js"));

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
    note: "Cohort review test."
  };

  function makeEntry(index, patch, exitPrice, exitReason, reviewed=false) {
    const draft = {
      ...baseDraft,
      ...patch,
      instrumentToken: 123456 + index,
      exchangeToken: String(98765 + index)
    };
    const openedObserved = "2026-12-01T14:" + String(index).padStart(2, "0") + ":00.000Z";
    const opened = positions.createBrokerDerivativePaperPosition(
      draft,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: draft.entry,
        source: "live_stream",
        observedAt: openedObserved
      },
      Date.parse(openedObserved) + 1_000
    );
    const exitObserved = new Date(Date.parse(openedObserved) + 60_000).toISOString();
    const closed = positions.closeBrokerDerivativePaperPosition(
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
    const archivedAt = new Date(Date.parse(closed.closedAt) + 1_000).toISOString();
    return {
      id: "broker-derivative-journal:" + closed.id,
      positionId: closed.id,
      archivedAt,
      position: closed,
      notes: reviewed ? [{
        id: "review_" + index,
        kind: "review_note",
        note: "Reviewed cohort result.",
        createdAt: new Date(Date.parse(archivedAt) + 1_000).toISOString()
      }] : []
    };
  }

  const niftyCeWin = makeEntry(1, {
    instrument:"NFO:NIFTY26DEC25000CE",
    symbol:"NIFTY26DEC25000CE",
    strike:25000
  }, 110, "manual", true);
  const niftyCeLoss = makeEntry(2, {
    instrument:"NFO:NIFTY26DEC25100CE",
    symbol:"NIFTY26DEC25100CE",
    strike:25100,
    direction:"short",
    stop:110,
    target:80
  }, 110, "stop_loss", false);
  const niftyPeWin = makeEntry(3, {
    instrument:"NFO:NIFTY26DEC25000PE",
    symbol:"NIFTY26DEC25000PE",
    instrumentType:"PE",
    strike:25000
  }, 120, "target", true);
  const bankWin = makeEntry(4, {
    instrument:"NFO:BANKNIFTY26DEC60000CE",
    symbol:"BANKNIFTY26DEC60000CE",
    name:"BANKNIFTY",
    strike:60000
  }, 115, "target", true);

  const result = cohorts.calculateBrokerDerivativeReviewCohorts([
    niftyCeWin, niftyCeLoss, niftyPeWin, bankWin
  ]);

  assert.equal(result.length, 3);
  assert.equal(result[0].underlying, "NIFTY");
  assert.equal(result[0].expiry, "2026-12-31");
  assert.equal(result[0].instrumentType, "CE");
  assert.equal(result[0].count, 2);
  assert.equal(result[0].wins, 1);
  assert.equal(result[0].losses, 1);
  assert.equal(result[0].breakeven, 0);
  assert.equal(result[0].winRate, 0.5);
  assert.equal(result[0].reviewedCount, 1);
  assert.equal(result[0].reviewCoverage, 0.5);
  assert.equal(result[0].longCount, 1);
  assert.equal(result[0].shortCount, 1);
  assert(Number.isFinite(result[0].averageNetR));
  assert(Number.isFinite(result[0].bestNetR));
  assert(Number.isFinite(result[0].worstNetR));

  const identities = result.slice(1).map(item =>
    item.underlying + "|" + item.expiry + "|" + item.instrumentType
  );
  assert(identities.includes("NIFTY|2026-12-31|PE"));
  assert(identities.includes("BANKNIFTY|2026-12-31|CE"));

  assert.deepEqual(cohorts.calculateBrokerDerivativeReviewCohorts([]), []);

  const tampered = structuredClone(niftyCeWin);
  tampered.position.netResultAfterPlanCosts = 999999;
  assert.throws(
    () => cohorts.calculateBrokerDerivativeReviewCohorts([tampered]),
    TypeError
  );
  assert.throws(
    () => cohorts.calculateBrokerDerivativeReviewCohorts([niftyCeWin, niftyCeWin]),
    TypeError
  );

  console.log("Broker derivative review cohort tests passed: underlying/expiry/type grouping, outcome/R aggregates, review coverage, direction counts, stable ordering, empty state, tamper and duplicate rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
