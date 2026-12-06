import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-symbol-search-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, [
    "src/modules/market-data/market-symbol-search.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--moduleResolution", "node",
    "--rootDir", "src",
    "--outDir", temp,
    "--lib", "ES2022,DOM",
    "--types", "node",
    "--typeRoots", resolve("node_modules/@types"),
    "--skipLibCheck",
    "--strict",
    "--ignoreConfig"
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });

  assert.equal(
    compiled.status,
    0,
    "Market symbol search compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const search = require(join(temp, "modules/market-data/market-symbol-search.js"));
  const options = require(join(temp, "domain/options-market-data.js"));
  const crypto = require(join(temp, "modules/market-data/crypto-market-catalog.js"));
  const fx = require(join(temp, "modules/market-data/fx-pair-catalog.js"));

  const catalog = search.marketSymbolSearchCatalog;
  assert.equal(
    catalog.filter((entry) => entry.kind === "index").length,
    options.indianOptionsUnderlyings.length,
    "Global search must cover every reviewed Indian index underlying."
  );
  assert.equal(
    catalog.filter((entry) => entry.kind === "crypto").length,
    crypto.cryptoMarketAssets.length,
    "Global search must cover every reviewed crypto market asset."
  );
  assert.equal(
    catalog.filter((entry) => entry.kind === "fx").length,
    fx.fxPairCatalog.length,
    "Global search must cover every reviewed FX pair."
  );
  assert.equal(
    new Set(catalog.map((entry) => entry.id)).size,
    catalog.length,
    "Global market search identities must be unique."
  );

  assert.equal(search.searchMarketSymbols("bank nifty")[0]?.symbol, "BANKNIFTY");
  assert.equal(search.searchMarketSymbols("nifty")[0]?.symbol, "NIFTY");
  assert.equal(search.searchMarketSymbols("bitcoin")[0]?.symbol, "BTCUSD");
  assert.equal(search.searchMarketSymbols("btc")[0]?.href, "/markets/crypto?symbol=BTCUSD");
  assert.equal(search.searchMarketSymbols("usd/inr")[0]?.symbol, "USDINR");
  assert.equal(search.searchMarketSymbols("usdinr")[0]?.href, "/markets/fx?pair=USDINR");
  assert.ok(
    search.searchMarketSymbols("rupee", 8).some((entry) => entry.symbol === "USDINR"),
    "Human-readable FX labels must remain searchable."
  );
  assert.deepEqual(
    search.searchMarketSymbols("INFY"),
    [],
    "Global suggestions must not fabricate an authoritative cash-equity directory."
  );
  assert.deepEqual(search.searchMarketSymbols("   "), []);
  assert.deepEqual(search.searchMarketSymbols("x".repeat(65)), []);
  assert.ok(search.searchMarketSymbols("usd", 2).length <= 2);
  assert.ok(search.searchMarketSymbols("usd", 99).length <= 8);

  const globalCommand = readFileSync("src/components/global-command.tsx", "utf8");
  const marketSearch = readFileSync("src/modules/market-data/market-symbol-search.ts", "utf8");
  const cryptoCatalog = readFileSync("src/modules/market-data/crypto-market-catalog.ts", "utf8");
  const fxCatalog = readFileSync("src/modules/market-data/fx-pair-catalog.ts", "utf8");

  assert.ok(
    globalCommand.includes('from "@/modules/market-data/market-symbol-search"') &&
      globalCommand.includes("data-market-symbol={item.symbol}"),
    "Global command must consume the bounded market symbol search result contract."
  );
  assert.ok(
    marketSearch.includes('from "./crypto-market-catalog"') &&
      marketSearch.includes('from "./fx-pair-catalog"') &&
      !marketSearch.includes('from "./crypto-market"') &&
      !marketSearch.includes('from "./fx-pair-reference"'),
    "Client-side symbol search must depend on lightweight catalogs, not provider/runtime modules."
  );
  for (const [name, source] of [["crypto", cryptoCatalog], ["FX", fxCatalog]]) {
    for (const forbidden of ["fetch(", "AbortSignal", "RequestInit", "process.env"]) {
      assert.ok(
        !source.includes(forbidden),
        `${name} search catalog must stay client-safe and transport-free: ${forbidden}`
      );
    }
  }

  console.log(
    "Global symbol search tests passed: reviewed index/crypto/FX catalogs, deterministic ranking, bounded results and client-safe imports verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
