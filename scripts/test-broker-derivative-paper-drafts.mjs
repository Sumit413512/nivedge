import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-broker-derivative-drafts-"));

try {
  const compiled = spawnSync(process.execPath, [
    process.env.NIVEDGE_TEST_TSC ?? resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/broker-derivative-paper-drafts.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--outDir", temp,
    "--skipLibCheck",
    "--strict",
    "--lib", "ES2022,DOM",
    "--ignoreConfig"
  ], { encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);

  const require = createRequire(import.meta.url);
  const api = require(join(temp, "modules/paper-trading/broker-derivative-paper-drafts.js"));

  let stored = null;
  let writes = 0;
  let failWrite = false;
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (_key, value) => {
        if (failWrite) throw new Error("quota");
        stored = value;
        writes += 1;
      }
    }
  });

  const contract = {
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
    segment: "NFO-OPT"
  };
  assert.deepEqual(api.readBrokerDerivativeContract(contract), contract);
  assert.equal(api.brokerDerivativePriceAligned(100, 0.05), true);
  assert.equal(api.brokerDerivativePriceAligned(100.03, 0.05), false);
  assert.equal(api.brokerDerivativeContractExpired("2026-12-31", Date.UTC(2026,11,31,10,0,0)), false);
  assert.equal(api.brokerDerivativeContractExpired("2026-12-31", Date.UTC(2027,0,1,0,0,0)), true);

  const draft = {
    ...contract,
    metadataRetrievedAt: "2026-12-01T08:30:00.000Z",
    direction: "long",
    lots: 2,
    entry: 100,
    stop: 90,
    target: 120,
    fees: 10,
    slippagePerUnit: 0.1,
    note: "Verified lot-based paper hypothesis."
  };

  const estimate = api.estimateBrokerDerivativeDraft(draft);
  assert.equal(estimate.totalUnits, 130);
  assert.equal(estimate.grossPriceValueReference, 13000);
  assert.equal(estimate.costs, 23);
  assert.equal(estimate.risk, 1323);
  assert.equal(estimate.reward, 2577);
  assert.equal(estimate.riskReward, 2577 / 1323);
  assert.ok(Math.abs(estimate.breakEven - (100 + 23 / 130)) < 1e-12);

  assert.deepEqual(api.saveBrokerDerivativeDraft(draft, Date.UTC(2026,11,1,12)), [draft]);
  assert.deepEqual(api.readBrokerDerivativeDrafts(), [draft]);
  assert.equal(api.brokerDerivativeDraftKey(draft), "NFO:NIFTY26DEC25000CE:123456");

  const updated = { ...draft, lots: 3, note: "Updated same exact provider contract." };
  assert.deepEqual(api.saveBrokerDerivativeDraft(updated, Date.UTC(2026,11,1,12)), [updated]);
  assert.equal(api.readBrokerDerivativeDrafts().length, 1);

  const backup = api.exportBrokerDerivativeDrafts();
  assert.deepEqual(api.parseBrokerDerivativeDraftBackup(backup), [updated]);
  stored = null;
  const restored = api.importBrokerDerivativeDrafts(backup);
  assert.equal(restored.added, 1);
  assert.equal(restored.skipped, 0);
  assert.deepEqual(api.readBrokerDerivativeDrafts(), [updated]);

  const beforeReplay = writes;
  assert.equal(api.importBrokerDerivativeDrafts(backup).skipped, 1);
  assert.equal(writes, beforeReplay, "replaying the same derivative backup must not write");

  assert.throws(
    () => api.saveBrokerDerivativeDraft(updated, Date.UTC(2027,0,1,0,0,0)),
    RangeError
  );

  const future = {
    ...draft,
    symbol: "NIFTY27JAN26000CE",
    instrument: "NFO:NIFTY27JAN26000CE",
    instrumentToken: 123457,
    exchangeToken: "98766",
    expiry: "2027-01-28",
    strike: 26000
  };
  assert.deepEqual(
    api.saveBrokerDerivativeDraft(future, Date.UTC(2026,11,1,12)).map(item => item.instrumentToken),
    [123457,123456]
  );

  const fut = {
    ...contract,
    instrument: "NFO:NIFTY26DECFUT",
    symbol: "NIFTY26DECFUT",
    instrumentToken: 223456,
    exchangeToken: "88765",
    strike: 0,
    instrumentType: "FUT",
    segment: "NFO-FUT"
  };
  assert.equal(api.readBrokerDerivativeContract(fut)?.strike, null);

  const wrap = drafts => JSON.stringify({
    format: "nivedge-broker-derivative-paper-drafts",
    version: 1,
    drafts
  });
  const invalid = [
    "{",
    "null",
    "[]",
    wrap([updated, updated]),
    wrap([{ ...updated, exchange: "NSE", instrument: "NSE:NIFTY26DEC25000CE" }]),
    wrap([{ ...updated, instrumentType: "EQ" }]),
    wrap([{ ...updated, segment: "NFO-OPT", exchange: "BFO", instrument: "BFO:NIFTY26DEC25000CE" }]),
    wrap([{ ...updated, instrumentToken: 0 }]),
    wrap([{ ...updated, exchangeToken: "unsafe-token" }]),
    wrap([{ ...updated, lotSize: 0 }]),
    wrap([{ ...updated, tickSize: 0 }]),
    wrap([{ ...updated, expiry: "2026-99-99" }]),
    wrap([{ ...updated, strike: null }]),
    wrap([{ ...updated, direction: "neutral" }]),
    wrap([{ ...updated, lots: 1.5 }]),
    wrap([{ ...updated, entry: 100.03 }]),
    wrap([{ ...updated, stop: 101 }]),
    wrap([{ ...updated, target: 90 }]),
    wrap([{ ...updated, fees: -1 }]),
    wrap([{ ...updated, slippagePerUnit: -1 }]),
    wrap([{ ...updated, note: "x".repeat(501) }]),
    JSON.stringify({ format: "nivedge-broker-derivative-paper-drafts", version: 2, drafts: [updated] }),
    "x".repeat(197000)
  ];
  for (const value of invalid) {
    const previous = stored;
    const count = writes;
    assert.throws(() => api.importBrokerDerivativeDrafts(value));
    assert.equal(stored, previous);
    assert.equal(writes, count);
  }

  failWrite = true;
  const unchanged = stored;
  assert.throws(() => api.saveBrokerDerivativeDraft({
    ...future,
    instrumentToken: 123458,
    exchangeToken: "98767",
    symbol: "NIFTY27FEB26000CE",
    instrument: "NFO:NIFTY27FEB26000CE",
    expiry: "2027-02-25"
  }, Date.UTC(2026,11,1,12)));
  assert.equal(stored, unchanged);
  failWrite = false;

  const removed = api.removeBrokerDerivativeDraft(api.brokerDerivativeDraftKey(updated));
  assert.equal(removed.some(item => item.instrumentToken === updated.instrumentToken), false);

  stored = JSON.stringify(Array.from({ length: 30 }, (_, index) => ({
    ...draft,
    symbol: "NIFTY27JAN" + String(25000 + index * 50) + "CE",
    instrument: "NFO:NIFTY27JAN" + String(25000 + index * 50) + "CE",
    instrumentToken: 500000 + index,
    exchangeToken: String(700000 + index),
    expiry: "2027-01-28",
    strike: 25000 + index * 50
  })));
  assert.throws(() => api.saveBrokerDerivativeDraft({
    ...future,
    instrumentToken: 999999,
    exchangeToken: "999999",
    symbol: "NIFTY27JAN30000CE",
    instrument: "NFO:NIFTY27JAN30000CE",
    strike: 30000
  }, Date.UTC(2026,11,1,12)), RangeError);

  console.log("Broker derivative paper-draft tests passed: exact provider contract identity, lot-based risk, tick alignment, expiry gating, replacement, backup/restore, malformed metadata rejection, storage failure and capacity boundaries verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
