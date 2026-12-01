import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-broker-derivative-positions-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-paper-positions.ts",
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
  const api = require(join(temp, "modules/paper-trading/broker-derivative-paper-positions.js"));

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
    note: "Paper-only position lifecycle test."
  };

  const observedAt = "2026-12-01T14:00:10.000Z";
  const openNow = Date.parse("2026-12-01T14:00:20.000Z");
  const openingMark = {
    instrument: draft.instrument,
    instrumentToken: draft.instrumentToken,
    lastPrice: 102,
    source: "live_stream",
    observedAt
  };

  const opened = api.createBrokerDerivativePaperPosition(draft, openingMark, openNow);
  assert.equal(opened.status, "open");
  assert.equal(opened.entry.price, 102);
  assert.equal(opened.entry.source, "live_stream");
  assert.equal(opened.openedAt, "2026-12-01T14:00:20.000Z");
  assert(opened.id.includes("NFO:NIFTY26DEC25000CE:123456"));

  const marked = api.markBrokerDerivativePaperPosition(opened, {
    ...openingMark,
    lastPrice: 105,
    observedAt: "2026-12-01T14:00:21.000Z"
  });
  assert.equal(marked.totalUnits, 130);
  assert.equal(marked.grossUnrealizedPnl, 390);
  assert.equal(marked.netScenarioAfterPlanCosts, 367);
  assert.equal(marked.boundary, "inside_plan");

  assert.throws(
    () => api.createBrokerDerivativePaperPosition(
      draft,
      { ...openingMark, observedAt: "2026-12-01T13:59:00.000Z" },
      openNow
    ),
    RangeError
  );
  assert.throws(
    () => api.createBrokerDerivativePaperPosition(
      draft,
      { ...openingMark, instrumentToken: 999999 },
      openNow
    ),
    TypeError
  );
  assert.throws(
    () => api.createBrokerDerivativePaperPosition(
      draft,
      { ...openingMark, lastPrice: 102.03 },
      openNow
    ),
    TypeError
  );
  assert.throws(
    () => api.createBrokerDerivativePaperPosition(
      draft,
      { ...openingMark, lastPrice: 90 },
      openNow
    ),
    RangeError
  );
  assert.throws(
    () => api.createBrokerDerivativePaperPosition(
      draft,
      { ...openingMark, lastPrice: 120 },
      openNow
    ),
    RangeError
  );

  assert.throws(
    () => api.closeBrokerDerivativePaperPosition(
      opened,
      { ...openingMark, lastPrice: 105, observedAt: "2026-12-01T14:00:22.000Z" },
      "stop_loss",
      Date.parse("2026-12-01T14:00:23.000Z")
    ),
    RangeError
  );
  assert.throws(
    () => api.closeBrokerDerivativePaperPosition(
      opened,
      { ...openingMark, lastPrice: 105, observedAt: "2026-12-01T14:00:22.000Z" },
      "target",
      Date.parse("2026-12-01T14:00:23.000Z")
    ),
    RangeError
  );

  const manualClosed = api.closeBrokerDerivativePaperPosition(
    opened,
    { ...openingMark, lastPrice: 107, observedAt: "2026-12-01T14:00:22.000Z" },
    "manual",
    Date.parse("2026-12-01T14:00:23.000Z")
  );
  assert.equal(manualClosed.status, "closed");
  assert.equal(manualClosed.exit.price, 107);
  assert.equal(manualClosed.exitReason, "manual");
  assert.equal(manualClosed.grossResult, 650);
  assert.equal(manualClosed.netResultAfterPlanCosts, 627);

  const targetClosed = api.closeBrokerDerivativePaperPosition(
    opened,
    { ...openingMark, lastPrice: 120, observedAt: "2026-12-01T14:00:22.000Z" },
    "target",
    Date.parse("2026-12-01T14:00:23.000Z")
  );
  assert.equal(targetClosed.exitReason, "target");
  assert.equal(targetClosed.grossResult, 2340);
  assert.equal(targetClosed.netResultAfterPlanCosts, 2317);

  const stopClosed = api.closeBrokerDerivativePaperPosition(
    opened,
    { ...openingMark, lastPrice: 90, observedAt: "2026-12-01T14:00:22.000Z" },
    "stop_loss",
    Date.parse("2026-12-01T14:00:23.000Z")
  );
  assert.equal(stopClosed.exitReason, "stop_loss");
  assert.equal(stopClosed.grossResult, -1560);
  assert.equal(stopClosed.netResultAfterPlanCosts, -1583);

  const shortDraft = {
    ...draft,
    symbol: "NIFTY26DEC24000PE",
    instrument: "NFO:NIFTY26DEC24000PE",
    instrumentToken: 123457,
    exchangeToken: "98766",
    strike: 24000,
    direction: "short",
    stop: 110,
    target: 80
  };
  const shortOpen = api.createBrokerDerivativePaperPosition(
    shortDraft,
    {
      instrument: shortDraft.instrument,
      instrumentToken: shortDraft.instrumentToken,
      lastPrice: 100,
      source: "quote_snapshot",
      observedAt
    },
    openNow
  );
  const shortMark = api.markBrokerDerivativePaperPosition(shortOpen, {
    instrument: shortDraft.instrument,
    instrumentToken: shortDraft.instrumentToken,
    lastPrice: 95,
    source: "live_stream",
    observedAt: "2026-12-01T14:00:21.000Z"
  });
  assert.equal(shortMark.grossUnrealizedPnl, 650);
  assert.equal(shortMark.netScenarioAfterPlanCosts, 627);

  let stored = null;
  let writes = 0;
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (_key, value) => {
        stored = value;
        writes += 1;
      }
    }
  });

  const sessionOpen = api.openSessionBrokerDerivativePaperPosition(draft, openingMark, openNow);
  assert.equal(sessionOpen.positions.length, 1);
  assert.equal(api.readBrokerDerivativePaperPositions()[0].status, "open");
  assert.throws(
    () => api.openSessionBrokerDerivativePaperPosition(draft, openingMark, openNow + 1),
    RangeError
  );

  const sessionClosed = api.closeSessionBrokerDerivativePaperPosition(
    sessionOpen.position.id,
    {
      ...openingMark,
      lastPrice: 107,
      observedAt: "2026-12-01T14:00:22.000Z"
    },
    "manual",
    Date.parse("2026-12-01T14:00:23.000Z")
  );
  assert.equal(sessionClosed.position.status, "closed");
  assert.equal(api.readBrokerDerivativePaperPositions()[0].netResultAfterPlanCosts, 627);

  const beforeTamperWrites = writes;
  const validStored = stored;
  const tampered = JSON.parse(validStored);
  tampered[0].netResultAfterPlanCosts = 999999;
  stored = JSON.stringify(tampered);
  assert.deepEqual(api.readBrokerDerivativePaperPositions(), []);
  assert.equal(writes, beforeTamperWrites);

  stored = validStored;
  const removed = api.removeClosedBrokerDerivativePaperPosition(sessionOpen.position.id);
  assert.deepEqual(removed, []);
  assert.equal(api.readBrokerDerivativePaperPositions().length, 0);

  assert.throws(
    () => api.removeClosedBrokerDerivativePaperPosition("missing"),
    RangeError
  );

  console.log("Broker derivative paper-position lifecycle tests passed: fresh explicit entry, exact provider identity, simulated-fill M2M, long/short behavior, stop/target reason binding, duplicate-open prevention, tamper rejection and closed-session cleanup verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
