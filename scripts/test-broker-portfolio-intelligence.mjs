import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-broker-portfolio-intelligence-"));

try {
  const tsc = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compilation = spawnSync(tsc, [
    "src/modules/brokers/portfolio-intelligence.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", tempDir,
    "--skipLibCheck",
    "--ignoreConfig"
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });

  if (compilation.error) throw compilation.error;
  assert.equal(compilation.status, 0, compilation.stdout + compilation.stderr);

  const require = createRequire(import.meta.url);
  const { summarizeBrokerPortfolio, brokerQuoteHref } = require(
    join(tempDir, "modules", "brokers", "portfolio-intelligence.js")
  );

  const summary = summarizeBrokerPortfolio({
    holdings: [
      { symbol: "INFY", exchange: "NSE", product: "CNC", quantity: 10, averagePrice: 1000, lastPrice: 1100, pnl: 1000 },
      { symbol: "TCS", exchange: "NSE", product: "CNC", quantity: 5, averagePrice: 3000, lastPrice: 2900, pnl: -500 }
    ],
    positions: [
      { symbol: "NIFTY26DEC25000CE", exchange: "NFO", product: "NRML", quantity: 2, averagePrice: 100, lastPrice: 120, pnl: 40 },
      { symbol: "USDINR26DEC", exchange: "CDS", product: "NRML", quantity: -100, averagePrice: 83, lastPrice: 82.5, pnl: 50 }
    ]
  });

  assert.ok(summary);
  assert.equal(summary.holdingsCostValue, 25000);
  assert.equal(summary.holdingsMarketValue, 25500);
  assert.equal(summary.holdingsPnl, 500);
  assert.equal(summary.positionsPnl, 90);
  assert.equal(summary.totalPnl, 590);
  assert.equal(summary.grossDisplayedExposure, 33990);
  assert.equal(summary.netDisplayedExposure, 17490);
  assert.deepEqual([summary.winners, summary.losers, summary.flat], [3, 1, 0]);
  assert.equal(summary.largestExposure?.symbol, "TCS");
  assert.equal(summary.largestExposure?.source, "holding");
  assert.equal(summary.largestExposureSharePercentage, 42.66);
  assert.deepEqual(summary.exchangeExposure.map(row => row.exchange), ["NSE", "CDS", "NFO"]);
  assert.equal(summary.exchangeExposure[0].displayedExposure, 25500);

  assert.equal(
    brokerQuoteHref("nse", "infy"),
    "/development/brokers?sync=1&quote=1&instrument=NSE%3AINFY#zerodha-market-depth"
  );
  assert.equal(
    brokerQuoteHref("NSE", "NIFTY 50"),
    "/development/brokers?sync=1&quote=1&instrument=NSE%3ANIFTY+50#zerodha-market-depth"
  );
  assert.equal(brokerQuoteHref("UNSAFE", "INFY"), null);
  assert.equal(brokerQuoteHref("NSE", "<script>"), null);

  assert.equal(summarizeBrokerPortfolio({
    holdings: [{ symbol: "INFY", exchange: "NSE", product: "CNC", quantity: 1, averagePrice: 1, lastPrice: Number.NaN, pnl: 0 }],
    positions: []
  }), null);

  const empty = summarizeBrokerPortfolio({ holdings: [], positions: [] });
  assert.ok(empty);
  assert.equal(empty.grossDisplayedExposure, 0);
  assert.equal(empty.largestExposure, null);
  assert.deepEqual(empty.exchangeExposure, []);

  console.log("Broker portfolio intelligence tests passed: holdings value, P&L, gross/net displayed exposure, concentration, exchange mix, safe quote deep-links and invalid-data fail-closed behavior verified.");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
