import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-broker-derivative-live-mark-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-paper-mark.ts",
    "src/modules/brokers/zerodha-market-tick-event.ts",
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
  const marks = require(join(temp, "modules/paper-trading/broker-derivative-paper-mark.js"));
  const events = require(join(temp, "modules/brokers/zerodha-market-tick-event.js"));

  const draft = {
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
    lots: 2,
    entry: 100,
    stop: 90,
    target: 120,
    fees: 10,
    slippagePerUnit: 0.1,
    note: "Paper-only derivative scenario."
  };

  const snapshot = marks.markBrokerDerivativePaperDraft(draft, {
    instrument: draft.instrument,
    instrumentToken: draft.instrumentToken,
    lastPrice: 105,
    source: "quote_snapshot",
    observedAt: "2026-12-01T14:00:00.000Z"
  });
  assert.equal(snapshot.totalUnits, 130);
  assert.equal(snapshot.grossScenarioPnl, 650);
  assert.equal(snapshot.netScenarioPnlAfterEnteredCosts, 627);
  assert.equal(snapshot.priceMoveFromPlannedEntry, 5);
  assert.equal(snapshot.boundary, "inside_plan");
  assert.equal(snapshot.distanceToStopPrice, 15);
  assert.equal(snapshot.distanceToTargetPrice, 15);

  const stop = marks.markBrokerDerivativePaperDraft(draft, {
    instrument: draft.instrument,
    instrumentToken: draft.instrumentToken,
    lastPrice: 90,
    source: "live_stream",
    observedAt: "2026-12-01T14:00:01.000Z"
  });
  assert.equal(stop.boundary, "stop_reached");
  assert.equal(stop.grossScenarioPnl, -1300);
  assert.equal(stop.netScenarioPnlAfterEnteredCosts, -1323);
  assert.equal(stop.distanceToStopPrice, 0);

  const target = marks.markBrokerDerivativePaperDraft(draft, {
    instrument: draft.instrument,
    instrumentToken: draft.instrumentToken,
    lastPrice: 120,
    source: "live_stream",
    observedAt: "2026-12-01T14:00:02.000Z"
  });
  assert.equal(target.boundary, "target_reached");
  assert.equal(target.grossScenarioPnl, 2600);
  assert.equal(target.netScenarioPnlAfterEnteredCosts, 2577);
  assert.equal(target.distanceToTargetPrice, 0);

  const shortDraft = {
    ...draft,
    direction: "short",
    stop: 110,
    target: 80
  };
  const shortMark = marks.markBrokerDerivativePaperDraft(shortDraft, {
    instrument: draft.instrument,
    instrumentToken: draft.instrumentToken,
    lastPrice: 95,
    source: "live_stream",
    observedAt: "2026-12-01T14:00:03.000Z"
  });
  assert.equal(shortMark.boundary, "inside_plan");
  assert.equal(shortMark.grossScenarioPnl, 650);
  assert.equal(shortMark.distanceToStopPrice, 15);
  assert.equal(shortMark.distanceToTargetPrice, 15);

  for (const invalid of [
    { instrument: "NFO:OTHER", instrumentToken: draft.instrumentToken, lastPrice: 100, source: "live_stream", observedAt: "2026-12-01T14:00:00.000Z" },
    { instrument: draft.instrument, instrumentToken: 999999, lastPrice: 100, source: "live_stream", observedAt: "2026-12-01T14:00:00.000Z" },
    { instrument: draft.instrument, instrumentToken: draft.instrumentToken, lastPrice: 0, source: "live_stream", observedAt: "2026-12-01T14:00:00.000Z" },
    { instrument: draft.instrument, instrumentToken: draft.instrumentToken, lastPrice: 100, source: "unknown", observedAt: "2026-12-01T14:00:00.000Z" },
    { instrument: draft.instrument, instrumentToken: draft.instrumentToken, lastPrice: 100, source: "live_stream", observedAt: "invalid" }
  ]) {
    assert.throws(() => marks.markBrokerDerivativePaperDraft(draft, invalid));
  }

  const now = Date.parse("2026-12-01T14:00:25.000Z");
  assert.equal(marks.brokerDerivativeLiveMarkAgeMs("2026-12-01T14:00:01.000Z", now), 24_000);
  assert.equal(marks.brokerDerivativeLiveMarkFresh("2026-12-01T14:00:01.000Z", now), true);
  assert.equal(marks.brokerDerivativeLiveMarkFresh("2026-12-01T13:59:59.000Z", now), false);

  const event = {
    instrument: draft.instrument,
    instrumentToken: draft.instrumentToken,
    lastPrice: 101.25,
    browserReceivedAt: "2026-12-01T14:00:05.000Z",
    relayReceivedAt: "2026-12-01T14:00:04.900Z",
    exchangeTimestamp: "2026-12-01T14:00:04.500Z",
    orderSubmission: "disabled",
    persistence: "none"
  };
  assert.deepEqual(events.readZerodhaMarketTickEventDetail(event), event);
  assert.equal(events.zerodhaMarketTickEventName, "nivedge:zerodha-market-tick");

  for (const invalidEvent of [
    null,
    { ...event, instrumentToken: 0 },
    { ...event, lastPrice: -1 },
    { ...event, browserReceivedAt: "invalid" },
    { ...event, relayReceivedAt: "invalid" },
    { ...event, exchangeTimestamp: "invalid" },
    { ...event, orderSubmission: "enabled" },
    { ...event, persistence: "session" }
  ]) {
    assert.equal(events.readZerodhaMarketTickEventDetail(invalidEvent), null);
  }

  console.log("Broker derivative live-mark tests passed: exact contract matching, long/short scenario arithmetic, stop/target boundaries, 25s live freshness and safe normalized tick-event validation verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
