import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const page = readFileSync("src/app/markets/crypto/page.tsx", "utf8");
const liveStream = readFileSync("src/components/market/live-crypto-stream.tsx", "utf8");
const marketAdapter = readFileSync("src/modules/market-data/crypto-market.ts", "utf8");
const perpetualAdapter = readFileSync("src/modules/market-data/crypto-perpetual.ts", "utf8");
const productBrowser = readFileSync("scripts/product-rehearsal/test-browser.mjs", "utf8");
const futuresContract = readFileSync("docs/04-architecture/60_KRAKEN_FUTURES_PUBLIC_DATA_V0_1.md", "utf8");
const command = readFileSync("src/components/global-command-dialog.tsx", "utf8");
const brokers = readFileSync("src/modules/brokers/public-provider-readiness.ts", "utf8");

assert(page.includes("LiveCryptoStream") && page.includes("TradingViewAdvancedChart") &&
  page.includes("No price is fabricated") && marketAdapter.includes("Kraken Spot REST") &&
  liveStream.includes("Kraken Spot WebSocket v2"),
  "Crypto market page must expose REST + WebSocket provider provenance and fail-closed data.");
assert(
  page.includes("Crypto execution is not") &&
    page.includes("does not place crypto orders") &&
    page.includes('params.view === "perpetual"') &&
    page.includes("Funding rate · absolute") &&
    page.includes("Next funding estimate · absolute") &&
    page.includes("Futures mapping not yet activated") &&
    perpetualAdapter.includes("Kraken Futures REST"),
  "Crypto workspace must separate spot/perpetual context, preserve provider funding semantics and keep execution disabled."
);
assert(
  !perpetualAdapter.includes("change24hPercent") &&
    !page.includes("pct(perpetual?.change24h") &&
    futuresContract.includes("GET https://futures.kraken.com/derivatives/api/v3/tickers"),
  "Perpetual integration must preserve provider-defined change24h semantics and the reviewed Futures endpoint."
);
assert(
  productBrowser.includes('/markets/crypto?symbol=BTCUSD&view=perpetual') &&
    productBrowser.includes("after-crypto-perpetual.png") &&
    productBrowser.includes("after-mobile-crypto-perpetual.png"),
  "Product browser rehearsal must retain desktop and mobile perpetual coverage."
);
assert(
  command.includes('href: "/markets/crypto"') &&
    brokers.includes("kraken_spot") &&
    brokers.includes("kraken_futures") &&
    brokers.includes("Public market data active") &&
    brokers.includes("Public derivatives data active"),
  "Crypto spot and futures public-data surfaces must be discoverable and represented in provider readiness."
);

const temp = mkdtempSync(join(tmpdir(), "nivedge-crypto-market-"));
try {
  const config = join(temp, "tsconfig.json");
  writeFileSync(config, JSON.stringify({
    extends: resolve("tsconfig.json"),
    compilerOptions: {
      noEmit: false, incremental: false, module: "Node16", moduleResolution: "Node16",
      rootDir: resolve("."), outDir: temp, types: ["node"], typeRoots: [resolve("node_modules/@types")]
    },
    files: [resolve("src/modules/market-data/crypto-market.ts")],
    include: [], exclude: []
  }, null, 2));
  const tsc = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compile = spawnSync(tsc, ["-p", config], { cwd: process.cwd(), encoding: "utf8", shell: process.platform === "win32" });
  assert.equal(compile.status, 0, compile.stdout + compile.stderr);
  const require = createRequire(import.meta.url);
  const market = require(join(temp, "src/modules/market-data/crypto-market.js"));

  assert.equal(market.readCryptoMarketSymbol("btcusd"), "BTCUSD");
  assert.equal(market.readCryptoMarketSymbol("dogeusd"), null);

  const fixture = {
    error: [],
    result: {
      PAIR: {
        a: ["60510.5","1","1"],
        b: ["60500.1","1","1"],
        c: ["60505.0","0.1"],
        v: ["100","1250.25"],
        p: ["60000","60100"],
        t: [100,1000],
        l: ["59000","58800"],
        h: ["61000","61200"],
        o: "59500"
      }
    }
  };
  const quote = market.normalizeKrakenTicker(market.cryptoMarketAssets[0], fixture, 1_800_000_000_000);
  assert.equal(quote?.symbol, "BTCUSD");
  assert.equal(quote?.last, 60505);
  assert.equal(quote?.high24h, 61200);
  assert.equal(quote?.low24h, 58800);
  assert.equal(quote?.volume24h, 1250.25);
  assert.ok(quote && quote.change24hPercent > 1.6 && quote.change24hPercent < 1.8);
  assert.equal(market.normalizeKrakenTicker(market.cryptoMarketAssets[0], {error:["bad"],result:{}}, 1_800_000_000_000), null);

  const depthFixture = {
    error: [],
    result: {
      PAIR: {
        bids: [["60500.0","1.25",1800000000],["60499.5","0.75",1800000001]],
        asks: [["60501.0","0.80",1800000000],["60501.5","1.10",1800000001]]
      }
    }
  };
  const depth = market.normalizeKrakenDepth(market.cryptoMarketAssets[0], depthFixture, 1_800_000_000_000);
  assert.equal(depth?.bids[0].price, 60500);
  assert.equal(depth?.asks[0].volume, 0.8);
  assert.equal(depth?.spread, 1);
  assert.ok(depth && depth.spreadPercent > 0);

  async function transport(input, init) {
    const url = new URL(input);
    assert.equal(url.origin, "https://api.kraken.com");
    assert.equal(init.method, "GET");
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    if (url.pathname === "/0/public/Ticker") return Response.json(fixture);
    if (url.pathname === "/0/public/Depth") {
      assert.equal(url.searchParams.get("count"), "5");
      return Response.json(depthFixture);
    }
    throw new Error("Unexpected Kraken path: " + url.pathname);
  }
  const snapshot = await market.readKrakenCryptoMarket(transport, false);
  assert.equal(snapshot.externalDataDisabled, false);
  assert.equal(snapshot.rows.length, 4);
  assert.ok(snapshot.rows.every(row => row.quote !== null));
  const book = await market.readKrakenOrderBook(market.cryptoMarketAssets[0], transport, false);
  assert.equal(book?.bids.length, 2);
  assert.equal(book?.asks.length, 2);
  const isolated = await market.readKrakenCryptoMarket(transport, true);
  assert.equal(isolated.externalDataDisabled, true);
  assert.ok(isolated.rows.every(row => row.quote === null));
  assert.equal(await market.readKrakenOrderBook(market.cryptoMarketAssets[0], transport, true), null);

  console.log("Crypto market workspace tests passed: reviewed assets, Kraken public ticker + top-5 order-book normalization, fail-closed provider handling and rehearsal isolation verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
