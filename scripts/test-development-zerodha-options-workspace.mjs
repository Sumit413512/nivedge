import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const developmentPage = readFileSync("src/app/development/options/page.tsx", "utf8");
const publicPage = readFileSync("src/app/options/page.tsx", "utf8");
const workspace = readFileSync("src/app/options/options-workspace.tsx", "utf8");
const contextBar = readFileSync("src/components/instrument-context-bar.tsx", "utf8");
const helperSource = readFileSync("src/modules/options/development-zerodha-workspace.ts", "utf8");
const developmentHome = readFileSync("src/app/development/page.tsx", "utf8");
const brokerPage = readFileSync("src/app/development/brokers/page.tsx", "utf8");

for (const contract of [
  "getApprovedDevelopmentAccount",
  "verifiedDevelopmentAccessToken",
  'invokeZerodhaEdge("status"',
  'invokeZerodhaEdge(\n        "option-chain"',
  "parseZerodhaOptionChainSnapshot",
  "projectDevelopmentZerodhaOptionChain",
  'optionsPath="/development/options"',
  'brokersPath="/development/brokers"',
  "30-second Development freshness policy",
  "Partial / nearest 31 strikes",
  "live order submission"
]) {
  assert(
    developmentPage.includes(contract),
    "Protected Development Options route is missing contract: " + contract
  );
}

assert(
  helperSource.includes("maxAgeMs: 30_000") &&
    helperSource.includes("maxFutureSkewMs: 5_000") &&
    helperSource.includes("requireFreshOptionChain") &&
    helperSource.includes("createOptionsWorkspaceFromFreshChain") &&
    helperSource.includes("marketDataConnected: false") &&
    helperSource.includes("brokerConnected: true"),
  "Development Zerodha projection must use strict freshness and fail closed while preserving broker connection state."
);

assert(
  publicPage.includes("readOptionsWorkspace") &&
    !publicPage.includes("invokeZerodhaEdge") &&
    !publicPage.includes("parseZerodhaOptionChainSnapshot") &&
    !publicPage.includes("verifiedDevelopmentAccessToken"),
  "Public /options must remain provider-isolated and disconnected from user-scoped Zerodha transport."
);

assert(
  workspace.includes('optionsPath = "/options"') &&
    workspace.includes('brokersPath = "/brokers"') &&
    workspace.includes("instrumentHref(optionsPath, item)") &&
    contextBar.includes('optionsPath = "/options"'),
  "Shared Options UI must preserve public defaults while allowing the protected Development route."
);

assert(
  developmentHome.includes('href="/development/options"') &&
    brokerPage.includes("Open full Development Options workspace"),
  "Development navigation must expose the protected Zerodha Options workspace."
);

for (const forbidden of [
  "submitOrder(",
  "place_order",
  "modify_order",
  "cancel_order",
  "service_role",
  "Math.random("
]) {
  assert(
    !developmentPage.toLowerCase().includes(forbidden.toLowerCase()) &&
      !helperSource.toLowerCase().includes(forbidden.toLowerCase()),
    "Development Options workspace contains forbidden behavior: " + forbidden
  );
}

const temp = mkdtempSync(join(tmpdir(), "nivedge-development-zerodha-options-"));
try {
  const tsc = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/options/development-zerodha-workspace.ts",
      "--target", "ES2022",
      "--module", "commonjs",
      "--rootDir", "src",
      "--outDir", temp,
      "--skipLibCheck",
      "--strict",
      "--lib", "ES2022,DOM",
      "--ignoreConfig"
    ],
    { cwd: process.cwd(), encoding: "utf8", shell: process.platform === "win32" }
  );
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);

  const require = createRequire(import.meta.url);
  const projection = require(join(temp, "modules/options/development-zerodha-workspace.js"));

  const leg = {
    ltp: 100,
    bid: 99.5,
    ask: 100.5,
    volume: 1000,
    openInterest: 2000,
    changeInOpenInterest: null,
    impliedVolatility: null,
    delta: null,
    gamma: null,
    theta: null,
    vega: null
  };
  const observation = {
    underlying: "NIFTY",
    exchange: "NSE",
    segment: "NFO",
    expiry: "2026-12-03",
    underlyingPrice: 25020,
    indiaVix: null,
    sourceReference: "zerodha-kite-user-scoped:NIFTY:2026-12-03",
    sourceLabel: "Zerodha Kite user-scoped full quote snapshot",
    observedAt: "2026-12-02T03:30:00.000Z",
    receivedAt: "2026-12-02T03:30:01.000Z",
    strikes: [
      { strike: 25000, call: leg, put: leg },
      { strike: 25100, call: leg, put: leg }
    ]
  };

  const fresh = projection.projectDevelopmentZerodhaOptionChain(
    observation,
    "2026-12-02T03:30:20.000Z"
  );
  assert.equal(fresh.status, "fresh");
  assert.equal(fresh.ageMs, 20_000);
  assert.equal(fresh.model.marketDataConnected, true);
  assert.equal(fresh.model.brokerConnected, true);
  assert.equal(fresh.model.snapshot.putCallRatio, null);
  assert.equal(fresh.model.snapshot.maxPain, null);
  assert.equal(fresh.model.snapshot.atmImpliedVolatility, null);
  assert.equal(fresh.model.snapshot.strikes.length, 2);

  const stale = projection.projectDevelopmentZerodhaOptionChain(
    observation,
    "2026-12-02T03:30:31.000Z"
  );
  assert.equal(stale.status, "stale");
  assert.equal(stale.model.marketDataConnected, false);
  assert.equal(stale.model.brokerConnected, true);
  assert.equal(stale.model.snapshot.strikes.length, 0);

  const future = projection.projectDevelopmentZerodhaOptionChain(
    {
      ...observation,
      observedAt: "2026-12-02T03:30:07.000Z",
      receivedAt: "2026-12-02T03:30:07.000Z"
    },
    "2026-12-02T03:30:00.000Z"
  );
  assert.equal(future.status, "future");
  assert.equal(future.model.marketDataConnected, false);
  assert.equal(future.model.brokerConnected, true);

  console.log(
    "Development Zerodha Options tests passed: protected transport boundary, strict freshness, partial-chain projection, route-aware navigation and public /options isolation verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
