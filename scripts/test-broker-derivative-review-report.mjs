import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-derivative-review-report-v3-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-review-report.ts",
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
  const reports = require(join(temp, "modules/paper-trading/broker-derivative-review-report.js"));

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
    note: "Filtered report test."
  };

  function makeEntry(index, {
    direction = "long",
    intendedEntry = 100,
    simulatedEntry = 100,
    stop = direction === "long" ? 90 : 110,
    target = direction === "long" ? 120 : 80,
    exitPrice,
    exitReason,
    reviewNote = ""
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
    const openedObserved = "2026-12-01T14:0" + index + ":00.000Z";
    const opened = positions.createBrokerDerivativePaperPosition(
      draft,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: simulatedEntry,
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
      notes: reviewNote ? [{
        id: "review_" + index,
        kind: "review_note",
        note: reviewNote,
        createdAt: new Date(Date.parse(archivedAt) + 1_000).toISOString()
      }] : []
    };
  }

  const longWin = makeEntry(1, {
    direction: "long",
    intendedEntry: 100,
    simulatedEntry: 101,
    stop: 90,
    target: 120,
    exitPrice: 111,
    exitReason: "manual",
    reviewNote: '=PRIVATE note, "never export body"'
  });
  const longLoss = makeEntry(2, {
    direction: "long",
    intendedEntry: 100,
    simulatedEntry: 100,
    stop: 90,
    target: 120,
    exitPrice: 90,
    exitReason: "stop_loss"
  });
  const shortWin = makeEntry(3, {
    direction: "short",
    intendedEntry: 100,
    simulatedEntry: 99,
    stop: 110,
    target: 80,
    exitPrice: 80,
    exitReason: "target",
    reviewNote: "Target discipline."
  });
  const entries = [longWin, longLoss, shortWin];

  const filter = {
    ...filters.defaultBrokerDerivativeReviewFilter,
    outcome: "win",
    exchange: "NFO",
    instrumentType: "CE",
    closedFrom: "2026-12-01",
    closedTo: "2026-12-01",
    sort: "best_net"
  };
  const report = reports.createBrokerDerivativeReviewReport(
    entries,
    filter,
    "NFO:NIFTY26DEC25000CE",
    Date.parse("2026-12-01T15:00:00.000Z")
  );

  assert.equal(report.format, "nivedge-broker-derivative-review-report");
  assert.equal(report.version, 3);
  assert.equal(report.restorable, false);
  assert.equal(
    report.accountingBoundary,
    "SIMULATED REVIEW ONLY — NOT BROKER STATEMENT / NOT ACCOUNT HISTORY"
  );
  assert.equal(
    report.privacyBoundary,
    "REVIEW NOTE TEXT EXCLUDED — COUNTS ONLY"
  );
  assert.equal(report.scope.kind, "contract");
  assert.equal(report.scope.instrument, "NFO:NIFTY26DEC25000CE");
  assert.equal(report.filter.outcome, "win");
  assert.equal(report.filter.exchange, "NFO");
  assert.equal(report.filter.instrumentType, "CE");
  assert.equal(report.filter.closedFrom, "2026-12-01");
  assert.equal(report.filter.closedTo, "2026-12-01");
  assert.equal(report.summary.total, 2);
  assert.equal(report.summary.wins, 2);
  assert.equal(report.summary.losses, 0);
  assert.equal(report.summary.longCount, 1);
  assert.equal(report.summary.shortCount, 1);
  assert.equal(report.summary.totalReviewNotes, 2);
  assert.equal(report.summary.entriesWithNotes, 2);
  assert.equal(report.summary.averageNetR, ((475 / 575) + (925 / 575)) / 2);
  assert.equal(report.summary.profitFactor, null);
  assert.equal(report.rows.length, 2);
  assert.equal(report.rows[0].symbol, shortWin.position.draft.symbol);
  assert.equal(report.rows[1].symbol, longWin.position.draft.symbol);
  assert.equal(report.rows[0].riskAtSimulatedEntry, 575);
  assert.equal(report.rows[0].netR, 925 / 575);
  assert.equal(report.rows[1].absoluteEntryDeviationTicks, 20);
  assert.equal(report.rows[1].adverseEntryDeviationTicks, 20);
  assert.equal(report.rows[0].reviewNoteCount, 1);
  assert.equal(report.rows[0].reviewed, true);
  assert.equal("reviewNotes" in report.rows[0], false);
  assert.equal("instrumentToken" in report.rows[0], false);
  assert.equal("exchangeToken" in report.rows[0], false);

  const json = reports.serializeBrokerDerivativeReviewReportJson(report);
  const parsed = JSON.parse(json);
  assert.equal(parsed.summary.total, 2);
  assert.equal(parsed.version, 3);
  assert.equal(parsed.filter.exchange, "NFO");
  assert.equal(parsed.filter.instrumentType, "CE");
  assert.equal(parsed.filter.closedFrom, "2026-12-01");
  assert.equal(parsed.filter.closedTo, "2026-12-01");
  assert.equal(parsed.rows[0].reviewNoteCount, 1);
  assert(!json.includes("PRIVATE note"));
  assert(!json.includes("Target discipline."));
  assert(!json.includes('"instrumentToken"'));
  assert(!json.includes('"exchangeToken"'));

  const csv = reports.serializeBrokerDerivativeReviewReportCsv(report);
  assert(csv.includes("# NIVEDGE derivative review report"));
  assert(csv.includes("SIMULATED REVIEW ONLY — NOT BROKER STATEMENT / NOT ACCOUNT HISTORY"));
  assert(csv.includes("REVIEW NOTE TEXT EXCLUDED — COUNTS ONLY"));
  assert(csv.includes("risk_at_simulated_entry"));
  assert(csv.includes("net_r"));
  assert(csv.includes("review_note_count"));
  assert(!csv.includes("PRIVATE note"));
  assert(!csv.includes("Target discipline."));
  assert(!csv.includes("instrumentToken"));
  assert(!csv.includes("exchangeToken"));
  assert(csv.includes('""exchange"":""NFO""'));
  assert(csv.includes('""instrumentType"":""CE""'));
  assert(csv.includes('""closedFrom"":""2026-12-01""'));
  assert(csv.includes('""closedTo"":""2026-12-01""'));

  const dateScopedEmpty = reports.createBrokerDerivativeReviewReport(
    entries,
    {
      ...filters.defaultBrokerDerivativeReviewFilter,
      closedFrom: "2026-12-02",
      closedTo: "2026-12-02"
    },
    null,
    Date.parse("2026-12-02T15:00:00.000Z")
  );
  assert.equal(dateScopedEmpty.summary.total, 0);
  assert.equal(dateScopedEmpty.filter.closedFrom, "2026-12-02");

  const empty = reports.createBrokerDerivativeReviewReport(
    entries,
    { ...filters.defaultBrokerDerivativeReviewFilter, query: "no-match-value" },
    null,
    Date.parse("2026-12-01T15:01:00.000Z")
  );
  assert.equal(empty.scope.kind, "journal");
  assert.equal(empty.summary.total, 0);
  assert.equal(empty.summary.averageNetR, 0);
  assert.equal(empty.rows.length, 0);

  const tampered = structuredClone(longWin);
  tampered.position.netResultAfterPlanCosts = 999999;
  assert.throws(
    () => reports.createBrokerDerivativeReviewReport(
      [tampered],
      filters.defaultBrokerDerivativeReviewFilter
    ),
    TypeError
  );
  assert.throws(
    () => reports.createBrokerDerivativeReviewReport(
      entries,
      filters.defaultBrokerDerivativeReviewFilter,
      "\u0000bad"
    ),
    TypeError
  );
  assert.throws(
    () => reports.createBrokerDerivativeReviewReport(
      entries,
      { ...filters.defaultBrokerDerivativeReviewFilter, outcome: "profit" }
    ),
    TypeError
  );
  assert.throws(
    () => reports.createBrokerDerivativeReviewReport(
      entries,
      filters.defaultBrokerDerivativeReviewFilter,
      null,
      -1
    ),
    RangeError
  );

  console.log("Broker derivative review report v3 tests passed: filtered JSON/CSV, exchange/type/India-date scope metadata, risk-normalized summary/rows, note-body privacy, provider-token omission, empty state, tamper/filter/scope/time rejection verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
