import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const temp = mkdtempSync(join(tmpdir(), "nivedge-broker-market-workbench-"));

try {
  const tsc = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compilation = spawnSync(tsc, [
    "src/modules/brokers/market-workbench.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--lib", "ES2022,DOM",
    "--skipLibCheck",
    "--strict",
    "--ignoreConfig"
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  assert.equal(compilation.status, 0, compilation.stdout + compilation.stderr);

  const require = createRequire(import.meta.url);
  const { buildBrokerMarketWorkbench } = require(
    join(temp, "modules", "brokers", "market-workbench.js")
  );

  const infy = buildBrokerMarketWorkbench("nse:infy");
  assert.ok(infy);
  assert.deepEqual(infy.instrument, {
    exchange: "NSE",
    symbol: "INFY",
    instrument: "NSE:INFY"
  });
  assert.equal(infy.tradingViewSymbol, "NSE:INFY");
  assert.equal(infy.traderHref, "/trader?broker=NSE%3AINFY");
  assert.equal(infy.researchHref, "/research?broker=NSE%3AINFY");
  assert.equal(infy.paperTradesHref, "/paper-trades?broker=NSE%3AINFY");
  assert.equal(
    infy.quoteHref,
    "/development/brokers?sync=1&quote=1&instrument=NSE%3AINFY#zerodha-market-depth"
  );
  assert.match(infy.chartBoundary, /Zerodha remains the source/);

  const reliance = buildBrokerMarketWorkbench("BSE:RELIANCE");
  assert.equal(reliance?.tradingViewSymbol, "BSE:RELIANCE");

  const derivative = buildBrokerMarketWorkbench("NFO:NIFTY26DEC25000CE");
  assert.ok(derivative);
  assert.equal(derivative.tradingViewSymbol, null);
  assert.match(derivative.chartBoundary, /Derivative and commodity contracts remain broker-data only/);
  assert.equal(derivative.traderHref, "/trader?broker=NFO%3ANIFTY26DEC25000CE");

  const unsupportedCashSymbol = buildBrokerMarketWorkbench("NSE:NIFTY 50");
  assert.ok(unsupportedCashSymbol);
  assert.equal(unsupportedCashSymbol.tradingViewSymbol, null);
  assert.match(unsupportedCashSymbol.chartBoundary, /will not guess a TradingView symbol/);

  for (const invalid of [
    undefined,
    ["NSE:INFY"],
    "UNSAFE:INFY",
    "NSE:<script>",
    "NSE:INFY:EXTRA",
    "NSE:"
  ]) {
    assert.equal(buildBrokerMarketWorkbench(invalid), null);
  }

  console.log("Broker market workbench tests passed: validated broker identity, reviewed NSE/BSE chart mapping, exact workflow handoffs and fail-closed derivative/ambiguous chart behavior verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
