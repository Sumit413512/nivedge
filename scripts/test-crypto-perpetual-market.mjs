import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-crypto-perpetual-"));

try {
  const config = join(temp, "tsconfig.json");
  writeFileSync(config, JSON.stringify({
    extends: resolve("tsconfig.json"),
    compilerOptions: {
      noEmit: false,
      incremental: false,
      module: "Node16",
      moduleResolution: "Node16",
      rootDir: resolve("."),
      outDir: temp,
      types: ["node"],
      typeRoots: [resolve("node_modules/@types")]
    },
    files: [resolve("src/modules/market-data/crypto-perpetual.ts")],
    include: [],
    exclude: []
  }, null, 2));

  const tsc = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compiled = spawnSync(tsc, ["-p", config], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  assert.equal(compiled.status, 0, (compiled.stdout ?? "") + (compiled.stderr ?? ""));

  const require = createRequire(import.meta.url);
  const market = require(join(temp, "src/modules/market-data/crypto-perpetual.js"));

  const fixture = {
    result: "success",
    serverTime: "2026-12-02T08:00:00.000Z",
    tickers: [
      {
        tag: "perpetual",
        pair: "XBT:USD",
        symbol: "PI_XBTUSD",
        markPrice: 92000,
        indexPrice: 92010,
        bid: 91995,
        ask: 92005,
        vol24h: 1000,
        openInterest: 4000,
        fundingRate: -0.12,
        fundingRatePrediction: -0.1,
        suspended: false,
        postOnly: false,
        change24h: 1.5
      },
      {
        tag: "perpetual",
        pair: "XBT:USD",
        symbol: "PF_XBTUSD",
        markPrice: 92020,
        indexPrice: 92010,
        bid: 92015,
        ask: 92025,
        vol24h: 2200,
        openInterest: 6000,
        fundingRate: 0.08,
        fundingRatePrediction: 0.06,
        suspended: false,
        postOnly: false,
        change24h: 1.75
      },
      {
        tag: "perpetual",
        pair: "ETH:USD",
        symbol: "PF_ETHUSD",
        markPrice: 3100,
        indexPrice: 3098,
        bid: 3099,
        ask: 3101,
        vol24h: 8000,
        openInterest: 12000,
        fundingRate: 0.01,
        fundingRatePrediction: 0.02,
        suspended: false,
        postOnly: true,
        change24h: -0.5
      },
      {
        tag: "month",
        pair: "XBT:USD",
        symbol: "FF_XBTUSD_261225",
        markPrice: 92500,
        indexPrice: 92010,
        bid: 92490,
        ask: 92510,
        vol24h: 100,
        openInterest: 300,
        suspended: false,
        postOnly: false,
        change24h: 2
      }
    ]
  };

  const normalized = market.normalizeKrakenPerpetualTickers(fixture);
  assert.ok(normalized);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].symbol, "BTCUSD");
  assert.equal(normalized[0].venueSymbol, "PF_XBTUSD", "PF perpetual must be preferred when multiple Kraken perpetual forms exist.");
  assert.equal(normalized[0].markPrice, 92020);
  assert.equal(normalized[0].openInterest, 6000);
  assert.equal(normalized[0].fundingRate, 0.08);
  assert.equal(normalized[0].fundingRatePrediction, 0.06);
  assert.equal(normalized[0].change24h, 1.75);
  assert.equal(normalized[0].asOf, "2026-12-02T08:00:00.000Z");
  assert.equal(normalized[1].symbol, "ETHUSD");
  assert.equal(normalized[1].postOnly, true);

  assert.equal(market.normalizeKrakenPerpetualTickers({ result: "error", serverTime: fixture.serverTime, tickers: [] }), null);
  assert.equal(market.normalizeKrakenPerpetualTickers({ result: "success", serverTime: "bad", tickers: [] }), null);
  const crossed = structuredClone(fixture);
  crossed.tickers[1].ask = 90000;
  const crossedNormalized = market.normalizeKrakenPerpetualTickers(crossed);
  assert.ok(crossedNormalized);
  assert.equal(crossedNormalized.some((quote) => quote.symbol === "BTCUSD"), true,
    "A malformed preferred ticker must fail closed while another valid perpetual for the same pair can remain usable.");
  assert.equal(crossedNormalized.find((quote) => quote.symbol === "BTCUSD")?.venueSymbol, "PI_XBTUSD");

  async function transport(input, init) {
    const url = new URL(input);
    assert.equal(url.origin, "https://futures.kraken.com");
    assert.equal(url.pathname, "/derivatives/api/v3/tickers");
    assert.equal(init.method, "GET");
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.accept, "application/json");
    return Response.json(fixture);
  }

  const snapshot = await market.readKrakenPerpetualMarket(transport, false);
  assert.equal(snapshot.externalDataDisabled, false);
  assert.equal(snapshot.rows.length, 4);
  assert.equal(snapshot.rows.find((row) => row.asset.symbol === "BTCUSD")?.quote?.venueSymbol, "PF_XBTUSD");
  assert.equal(snapshot.rows.find((row) => row.asset.symbol === "ETHUSD")?.quote?.source, "Kraken Futures REST");
  assert.equal(snapshot.rows.find((row) => row.asset.symbol === "SOLUSD")?.quote, null);

  const pkg = readFileSync("package.json", "utf8");
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");
  assert.ok(
    pkg.includes('"test:crypto-perpetual-market": "node scripts/test-crypto-perpetual-market.mjs"') &&
      pkg.includes("npm run test:crypto-perpetual-market"),
    "Crypto perpetual regression must stay in npm verify."
  );
  assert.ok(
    ci.includes("npm run test:crypto-perpetual-market"),
    "CI must execute the crypto perpetual regression explicitly."
  );

  const isolated = await market.readKrakenPerpetualMarket(transport, true);
  assert.equal(isolated.externalDataDisabled, true);
  assert.ok(isolated.rows.every((row) => row.quote === null));

  const unavailable = await market.readKrakenPerpetualMarket(async () => {
    throw new Error("provider down");
  }, false);
  assert.equal(unavailable.externalDataDisabled, false);
  assert.ok(unavailable.rows.every((row) => row.quote === null));

  console.log(
    "Crypto perpetual tests passed: Kraken Futures public ticker normalization, PF preference, funding/open-interest context, crossed-market rejection, provider failure and rehearsal isolation verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
