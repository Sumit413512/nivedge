import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const component = readFileSync("src/components/market/tradingview-advanced-chart.tsx", "utf8");
const workspace = readFileSync("src/app/trader/trader-workspace.tsx", "utf8");
const brokerPage = readFileSync("src/app/brokers/page.tsx", "utf8");
const readiness = readFileSync("src/modules/brokers/public-provider-readiness.ts", "utf8");

for (const required of [
  "https://widgets.tradingview-widget.com/w/en/tv-advanced-chart.js",
  '"tv-advanced-chart"',
  'widget.setAttribute("symbol", symbol)',
  'interval = "15"',
  'widget.setAttribute("interval", interval)',
  '"15" | "60" | "D" | "W"',
  "customElements.whenDefined",
  'process.env.NEXT_PUBLIC_APP_ENV === "nivedge-product-rehearsal"',
  "External market widgets are disabled in the isolated local rehearsal.",
  "External market chart · TradingView"
]) {
  assert(component.includes(required), `TradingView chart integration is missing: ${required}`);
}
assert(!component.includes("dangerouslySetInnerHTML"), "External chart integration must not inject copied HTML.");
assert(!component.includes("external-embedding/embed-widget-advanced-chart.js"), "Legacy iframe-injection widget must not return.");
assert(workspace.includes("TradingViewAdvancedChart") && workspace.includes("resolveTradingViewSymbol"),
  "Trader workspace must render the reviewed external chart through the symbol resolver.");
assert(brokerPage.includes("publicBrokerReadiness") && brokerPage.includes("Live order submission"),
  "Broker page must expose provider readiness without activating live orders.");
assert(readiness.includes("Business onboarding paused") && readiness.includes("App credentials required") &&
  readiness.includes("Partner onboarding required"), "Broker readiness must preserve current external activation blockers.");

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-tv-symbol-"));
const outDir = join(tempDir, "out");
const repoRoot = process.cwd();
const tsconfigPath = join(tempDir, "tsconfig.json");

try {
  writeFileSync(tsconfigPath, JSON.stringify({
    extends: resolve(repoRoot, "tsconfig.json"),
    compilerOptions: {
      noEmit: false,
      incremental: false,
      module: "Node16",
      moduleResolution: "Node16",
      rootDir: repoRoot,
      outDir
    },
    files: [resolve(repoRoot, "src/modules/market-data/tradingview-symbol.ts")],
    include: [],
    exclude: []
  }, null, 2));

  const tscBinary = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compile = spawnSync(tscBinary, ["-p", tsconfigPath], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  if (compile.error) throw compile.error;
  assert(compile.status === 0, `TradingView symbol test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`);

  const require = createRequire(import.meta.url);
  const { resolveTradingViewSymbol } =
    require(join(outDir, "src", "modules", "market-data", "tradingview-symbol.js"));

  assert(resolveTradingViewSymbol({ symbol: "NIFTY" }) === "NSE:NIFTY", "NIFTY mapping drifted.");
  assert(resolveTradingViewSymbol({ symbol: "BANKNIFTY" }) === "NSE:BANKNIFTY", "BANKNIFTY mapping drifted.");
  assert(resolveTradingViewSymbol({ symbol: "FINNIFTY" }) === "NSE:CNXFINANCE", "FINNIFTY mapping drifted.");
  assert(resolveTradingViewSymbol({ symbol: "INFY", market: "NSE" }) === "NSE:INFY", "NSE equity mapping drifted.");
  assert(resolveTradingViewSymbol({ symbol: "500325", market: "BSE" }) === "BSE:500325", "BSE equity mapping drifted.");
  assert(resolveTradingViewSymbol({ symbol: "BTCUSD", market: "KRAKEN" }) === "KRAKEN:BTCUSD", "BTC Kraken mapping drifted.");
  assert(resolveTradingViewSymbol({ symbol: "ETHUSD", market: "KRAKEN" }) === "KRAKEN:ETHUSD", "ETH Kraken mapping drifted.");
  assert(resolveTradingViewSymbol({ symbol: "SOLUSD", market: "KRAKEN" }) === "KRAKEN:SOLUSD", "SOL Kraken mapping drifted.");
  assert(resolveTradingViewSymbol({ symbol: "XRPUSD", market: "KRAKEN" }) === "KRAKEN:XRPUSD", "XRP Kraken mapping drifted.");
  assert(resolveTradingViewSymbol({ symbol: "DOGEUSD", market: "KRAKEN" }) === null, "Unreviewed crypto symbols must fail closed.");
  assert(resolveTradingViewSymbol({ symbol: "NIFTY26DEC25000CE", market: "NFO" }) === null,
    "Unreviewed derivative symbols must fail closed.");
  assert(resolveTradingViewSymbol({ symbol: "<script>", market: "NSE" }) === null,
    "Unsafe symbol input must fail closed.");

  console.log("Live market connectivity tests passed: reviewed TradingView mappings, safe embed contract and broker activation boundaries verified.");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
