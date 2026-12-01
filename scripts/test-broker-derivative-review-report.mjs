import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-derivative-review-report-"));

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
    note: "Review report test."
  };

  function entry(index, exitPrice, exitReason, direction, note = "") {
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
    const observedAt = "2026-12-01T14:0" + index + ":00.000Z";
    const opened = positions.createBrokerDerivativePaperPosition(
      draft,
      {
        instrument: draft.instrument,
        instrumentToken: draft.instrumentToken,
        lastPrice: 100,
        source: "live_stream",
        observedAt
      },
      Date.parse(observedAt) + 1_000
    );
    const exitObservedAt = new Date(Date.parse(observedAt) + 60_000).toISOString();
    const closed = positions.closeBrokerDerivativePaperPosition(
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
    const archivedAt = new Date(Date.parse(closed.closedAt) + 1_000).toISOString();
    return {
      id: "broker-derivative-journal:" + closed.id,
      positionId: closed.id,
      archivedAt,
      position: closed,
      notes: note ? [{
        id: "review_" + index,
        kind: "review_note",
        note,
        createdAt: new Date(Date.parse(archivedAt) + 1_000).toISOString()
      }] : []
    };
  }

  const longWin = entry(1, 105, "manual", "long", 'Good entry, "patient" exit.');
  const longLoss = entry(2, 90, "stop_loss", "long");
  const shortWin = entry(3, 80, "target", "short", "Target discipline.");
  const entries = [longWin, longLoss, shortWin];

  const filter = {
    ...filters.defaultBrokerDerivativeReviewFilter,
    outcome: "win",
    sort: "best_net"
  };
  const report = reports.createBrokerDerivativeReviewReport(
    entries,
    filter,
    "NFO:NIFTY26DEC25000CE",
    Date.parse("2026-12-01T15:00:00.000Z")
  );

  assert.equal(report.format, "nivedge-broker-derivative-review-report");
  assert.equal(report.version, 1);
  assert.equal(report.accountingBoundary, "SIMULATED REVIEW ONLY — NOT BROKER P&L / NOT ACCOUNT HISTORY");
  assert.equal(report.scope.kind, "contract");
  assert.equal(report.scope.instrument, "NFO:NIFTY26DEC25000CE");
  assert.equal(report.filter.outcome, "win");
  assert.equal(report.summary.total, 2);
  assert.equal(report.summary.wins, 2);
  assert.equal(report.summary.losses, 0);
  assert.equal(report.summary.longCount, 1);
  assert.equal(report.summary.shortCount, 1);
  assert.equal(report.summary.entriesWithNotes, 2);
  assert.equal(report.summary.totalReviewNotes, 2);
  assert.equal(report.rows.length, 2);
  assert.equal(report.rows[0].symbol, shortWin.position.draft.symbol);
  assert.equal(report.rows[1].symbol, longWin.position.draft.symbol);
  assert.equal("instrumentToken" in report.rows[0], false);
  assert.equal("exchangeToken" in report.rows[0], false);

  const json = reports.serializeBrokerDerivativeReviewReportJson(report);
  const parsed = JSON.parse(json);
  assert.equal(parsed.summary.total, 2);
  assert.equal(parsed.rows[0].reviewNotes[0].note, "Target discipline.");
  assert(!json.includes('"instrumentToken"'));
  assert(!json.includes('"exchangeToken"'));

  const csv = reports.serializeBrokerDerivativeReviewReportCsv(report);
  assert(csv.includes("# NIVEDGE derivative review report"));
  assert(csv.includes("SIMULATED REVIEW ONLY — NOT BROKER P&L / NOT ACCOUNT HISTORY"));
  assert(csv.includes("review_note_count"));
  assert(csv.includes('Good entry, ""patient"" exit.'));
  assert(!csv.includes("instrumentToken"));
  assert(!csv.includes("exchangeToken"));

  const nullableStrikeReport = structuredClone(report);
  nullableStrikeReport.rows[0].strike = null;
  const nullableStrikeCsv =
    reports.serializeBrokerDerivativeReviewReportCsv(nullableStrikeReport);
  assert(nullableStrikeCsv.includes(",2026-12-31,,short,"));

  const empty = reports.createBrokerDerivativeReviewReport(
    entries,
    { ...filters.defaultBrokerDerivativeReviewFilter, query: "no-match-value" },
    null,
    Date.parse("2026-12-01T15:01:00.000Z")
  );
  assert.equal(empty.scope.kind, "journal");
  assert.equal(empty.summary.total, 0);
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
      filters.defaultBrokerDerivativeReviewFilter,
      null,
      -1
    ),
    RangeError
  );

  console.log("Broker derivative review report tests passed: filtered JSON/CSV export, analytics summary, note escaping, nullable FUT strike serialization, secret-free rows, empty state, tamper rejection and scope validation verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
