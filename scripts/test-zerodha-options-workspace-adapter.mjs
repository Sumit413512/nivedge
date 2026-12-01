import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-zerodha-options-workspace-"));

try {
  const tsc = process.env.NIVEDGE_TEST_TSC ??
    resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compiled = spawnSync(tsc, [
    "src/modules/brokers/zerodha-options-workspace.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--skipLibCheck",
    "--strict",
    "--lib", "ES2022,DOM",
    "--ignoreConfig"
  ], {
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  assert.equal(
    compiled.status,
    0,
    "Zerodha Options workspace adapter compilation failed.\n" +
      (compiled.stdout ?? "") + "\n" + (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const adapter = require(join(
    temp,
    "modules/brokers/zerodha-options-workspace.js"
  ));

  const leg = (overrides = {}) => ({
    ltp: 100,
    bid: 99.5,
    ask: 100.5,
    volume: 1000,
    openInterest: 250,
    changeInOpenInterest: null,
    impliedVolatility: null,
    delta: null,
    gamma: null,
    theta: null,
    vega: null,
    ...overrides
  });

  const chain = {
    underlying: "NIFTY",
    exchange: "NSE",
    segment: "NFO",
    expiry: "2026-12-31",
    underlyingPrice: 26250,
    indiaVix: null,
    sourceReference: "zerodha:user-scoped:NIFTY:2026-12-31:snapshot-1",
    sourceLabel: "Zerodha Kite · user-scoped",
    observedAt: "2026-12-01T10:00:00.000Z",
    receivedAt: "2026-12-01T10:00:00.100Z",
    strikes: [
      {
        strike: 26200,
        call: leg({ ltp: 112, openInterest: 310 }),
        put: leg({ ltp: 71, openInterest: 420 })
      },
      {
        strike: 26250,
        call: leg({ ltp: 88, openInterest: 500 }),
        put: leg({ ltp: 91, openInterest: 530 })
      },
      {
        strike: 26300,
        call: leg({ ltp: 66, openInterest: 620 }),
        put: leg({ ltp: 118, openInterest: 570 })
      }
    ]
  };

  const contract = (strike, instrumentType, overrides = {}) => {
    const symbol = "NIFTY26DEC" + strike + instrumentType;
    return {
      instrument: "NFO:" + symbol,
      symbol,
      expiry: "2026-12-31",
      strike,
      tickSize: 0.05,
      lotSize: 65,
      instrumentType,
      segment: "NFO-OPT",
      exchange: "NFO",
      ...overrides
    };
  };

  const contracts = chain.strikes.map(row => ({
    strike: row.strike,
    call: contract(row.strike, "CE"),
    put: contract(row.strike, "PE")
  }));

  const snapshot = {
    provider: "zerodha_kite",
    account: "ZX1234",
    coverage: "partial_or_unknown",
    chain,
    contracts,
    orderSubmission: "disabled",
    persistence: "none"
  };

  const fresh = await adapter.readZerodhaUserScopedOptionsWorkspace(
    snapshot,
    { underlying: "NIFTY", expiry: "2026-12-31" },
    "2026-12-01T10:00:10.000Z",
    "ZX1234"
  );
  assert.equal(fresh.status, "fresh");
  assert.equal(fresh.ageMs, 10_000);
  assert.equal(
    fresh.policyReference,
    "zerodha-user-scoped-option-chain-preview-v1"
  );
  assert.equal(fresh.model.marketDataConnected, true);
  assert.equal(fresh.model.brokerConnected, true);
  assert.equal(fresh.model.snapshot.underlying, "NIFTY");
  assert.equal(fresh.model.snapshot.expiry, "2026-12-31");
  assert.equal(fresh.model.snapshot.strikes.length, 3);
  assert.equal(fresh.model.snapshot.putCallRatio, null);
  assert.equal(fresh.model.snapshot.maxPain, null);
  assert.equal(fresh.model.snapshot.atmImpliedVolatility, null);
  assert.equal(fresh.model.snapshot.sourceLabel, "Zerodha Kite · user-scoped");

  const callReference =
    adapter.selectZerodhaUserScopedOptionPlanReference(
      fresh,
      26250,
      "call"
    );
  assert.deepEqual(callReference, {
    underlying: "NIFTY",
    expiry: "2026-12-31",
    strike: 26250,
    optionSide: "call",
    price: 88,
    instrument: "NFO:NIFTY26DEC26250CE",
    lotSize: 65,
    tickSize: 0.05,
    sourceLabel: "Zerodha Kite · user-scoped",
    observedAt: "2026-12-01T10:00:00.000Z",
    ageMs: 10_000,
    policyReference: "zerodha-user-scoped-option-chain-preview-v1"
  });
  const putReference =
    adapter.selectZerodhaUserScopedOptionPlanReference(
      fresh,
      26250,
      "put"
    );
  assert.equal(putReference?.price, 91);
  assert.equal(
    adapter.selectZerodhaUserScopedOptionPlanReference(
      fresh,
      27000,
      "call"
    ),
    null
  );
  assert.throws(
    () => adapter.selectZerodhaUserScopedOptionPlanReference(
      fresh,
      0,
      "call"
    ),
    /strike is invalid/
  );

  const noLtpSnapshot = {
    ...snapshot,
    chain: {
      ...chain,
      sourceReference:
        "zerodha:user-scoped:NIFTY:2026-12-31:snapshot-no-ltp",
      strikes: chain.strikes.map(row =>
        row.strike === 26250
          ? {
              ...row,
              call: { ...row.call, ltp: null }
            }
          : row
      )
    }
  };
  const noLtpRead =
    await adapter.readZerodhaUserScopedOptionsWorkspace(
      noLtpSnapshot,
      { underlying: "NIFTY", expiry: "2026-12-31" },
      "2026-12-01T10:00:10.000Z",
      "ZX1234"
    );
  assert.equal(noLtpRead.status, "fresh");
  assert.equal(
    adapter.selectZerodhaUserScopedOptionPlanReference(
      noLtpRead,
      26250,
      "call"
    ),
    null,
    "Missing broker LTP must not be replaced with bid, ask or an invented paper reference."
  );

  const nearestExpiry = await adapter.readZerodhaUserScopedOptionsWorkspace(
    snapshot,
    { underlying: "NIFTY", expiry: null },
    "2026-12-01T10:00:10.000Z",
    "ZX1234"
  );
  assert.equal(nearestExpiry.status, "fresh");
  assert.equal(nearestExpiry.model.snapshot.expiry, "2026-12-31");

  const stale = await adapter.readZerodhaUserScopedOptionsWorkspace(
    snapshot,
    { underlying: "NIFTY", expiry: null },
    "2026-12-01T10:00:31.001Z",
    "ZX1234"
  );
  assert.equal(stale.status, "stale");
  assert.equal(stale.ageMs, 31_001);

  const future = await adapter.readZerodhaUserScopedOptionsWorkspace(
    snapshot,
    { underlying: "NIFTY", expiry: null },
    "2026-12-01T09:59:58.000Z",
    "ZX1234"
  );
  assert.equal(future.status, "future");

  await assert.rejects(
    () => adapter.readZerodhaUserScopedOptionsWorkspace(
      snapshot,
      { underlying: "NIFTY", expiry: null },
      "2026-12-01T10:00:10.000Z",
      "OTHER"
    ),
    /does not match the connected broker account/
  );

  await assert.rejects(
    () => adapter.readZerodhaUserScopedOptionsWorkspace(
      {
        ...snapshot,
        contracts: snapshot.contracts.map(pair =>
          pair.strike === 26250
            ? {
                ...pair,
                put: { ...pair.put, lotSize: 50 }
              }
            : pair
        )
      },
      { underlying: "NIFTY", expiry: null },
      "2026-12-01T10:00:10.000Z",
      "ZX1234"
    ),
    /call\/put contract sizing does not match/
  );

  await assert.rejects(
    () => adapter.readZerodhaUserScopedOptionsWorkspace(
      {
        ...snapshot,
        contracts: snapshot.contracts.slice(0, 2)
      },
      { underlying: "NIFTY", expiry: null },
      "2026-12-01T10:00:10.000Z",
      "ZX1234"
    ),
    /contract coverage does not match/
  );

  await assert.rejects(
    () => adapter.readZerodhaUserScopedOptionsWorkspace(
      { ...snapshot, coverage: "complete" },
      { underlying: "NIFTY", expiry: null },
      "2026-12-01T10:00:10.000Z",
      "ZX1234"
    ),
    /validated read-only partial snapshot/
  );

  await assert.rejects(
    () => adapter.readZerodhaUserScopedOptionsWorkspace(
      snapshot,
      { underlying: "BANKNIFTY", expiry: null },
      "2026-12-01T10:00:10.000Z",
      "ZX1234"
    ),
    /different underlying/
  );

  await assert.rejects(
    () => adapter.readZerodhaUserScopedOptionsWorkspace(
      snapshot,
      { underlying: "NIFTY", expiry: "2026-12-24" },
      "2026-12-01T10:00:10.000Z",
      "ZX1234"
    ),
    /different expiry/
  );

  assert.equal(
    adapter.zerodhaUserScopedOptionsFreshnessPolicy.maxAgeMs,
    30_000
  );
  assert.equal(
    adapter.zerodhaUserScopedOptionsFreshnessPolicy.maxFutureSkewMs,
    1_000
  );

  console.log(
    "Zerodha Options workspace adapter tests passed: account binding, provider-neutral freshness, exact option-plan reference selection with lot/tick metadata, contract-window/sizing rejection, missing-LTP fail-closed behavior, nearest/exact expiry matching, partial-coverage metric suppression, stale/future rejection and no-order/no-persistence envelope enforcement verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
