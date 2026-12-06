import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-equity-swing-"));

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
    files: [
      resolve("src/modules/market-data/equity-swing-workspace.ts"),
      resolve("src/modules/brokers/workflow-context.ts"),
      resolve("src/modules/market-data/tradingview-symbol.ts")
    ],
    include: [],
    exclude: []
  }, null, 2));

  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, ["-p", config], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  assert.equal(
    compiled.status,
    0,
    "Equity swing module compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const equity = require(
    join(temp, "src/modules/market-data/equity-swing-workspace.js")
  );

  const infy = equity.buildEquitySwingWorkspace("NSE", "infy", "weekly");
  assert.ok(infy);
  assert.deepEqual(infy.instrument, {
    exchange: "NSE",
    symbol: "INFY",
    instrument: "NSE:INFY"
  });
  assert.equal(infy.tradingViewSymbol, "NSE:INFY");
  assert.equal(infy.timeframe, "weekly");
  assert.equal(infy.chartInterval, "W");
  assert.equal(infy.traderHref, "/trader?broker=NSE%3AINFY");
  assert.equal(infy.researchHref, "/research?broker=NSE%3AINFY");
  assert.equal(infy.paperTradesHref, "/paper-trades?broker=NSE%3AINFY");

  const bse = equity.buildEquitySwingWorkspace("bse", "500325", "daily");
  assert.ok(bse);
  assert.equal(bse.tradingViewSymbol, "BSE:500325");
  assert.equal(bse.chartInterval, "D");
  assert.equal(bse.timeframe, "daily");

  const defaultWorkspace = equity.defaultEquitySwingWorkspace();
  assert.equal(defaultWorkspace.instrument.instrument, "NSE:INFY");
  assert.equal(defaultWorkspace.timeframe, "daily");
  assert.equal(defaultWorkspace.chartInterval, "D");

  assert.equal(equity.readEquityExchange("nse"), "NSE");
  assert.equal(equity.readEquityExchange(" BSE "), "BSE");
  assert.equal(equity.readEquityExchange("NFO"), null);
  assert.equal(equity.readEquitySwingTimeframe("weekly"), "weekly");
  assert.equal(equity.readEquitySwingTimeframe("anything"), "daily");

  for (const invalid of [
    ["NFO", "NIFTY26DEC25000CE", "daily"],
    ["MCX", "GOLD", "daily"],
    ["NSE", "<script>", "daily"],
    ["NSE", "NIFTY 50", "daily"],
    ["UNSAFE", "INFY", "daily"],
    [null, "INFY", "daily"],
    ["NSE", ["INFY"], "daily"]
  ]) {
    assert.equal(
      equity.buildEquitySwingWorkspace(...invalid),
      null,
      "Invalid/ambiguous equity identity must fail closed: " + JSON.stringify(invalid)
    );
  }

  const page = readFileSync("src/app/markets/equities/page.tsx", "utf8");
  const styles = readFileSync("src/app/markets/equities/equities.module.css", "utf8");
  const chart = readFileSync("src/components/market/tradingview-advanced-chart.tsx", "utf8");
  const command = readFileSync("src/components/global-command-dialog.tsx", "utf8");
  const marketNav = readFileSync("src/components/market/market-mode-nav.tsx", "utf8");
  const browser = readFileSync("scripts/product-rehearsal/test-browser.mjs", "utf8");
  const pkg = readFileSync("package.json", "utf8");
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");

  for (const required of [
    "Equity swing workspace",
    "Public quote",
    "Last traded price",
    "Bid / ask",
    "Broker-scoped only",
    "No reviewed feed",
    "Chart first. Thesis second. Paper plan before execution.",
    "An external chart is not a NIVEDGE quote feed.",
    "TradingViewAdvancedChart",
    "interval={workspace.chartInterval}"
  ]) {
    assert.ok(page.includes(required), `Equity workspace is missing: ${required}`);
  }

  for (const forbidden of [
    "fetch(",
    "submitOrder(",
    "placeOrder(",
    "createClient(",
    "supabase.",
    "service_role",
    "Math.random(",
    "setInterval("
  ]) {
    assert.ok(
      !page.includes(forbidden),
      `Equity public page must not activate provider/execution behavior: ${forbidden}`
    );
  }

  assert.ok(
    chart.includes('export type TradingViewChartInterval = "15" | "60" | "D" | "W"') &&
      chart.includes('interval = "15"') &&
      chart.includes('widget.setAttribute("interval", interval)'),
    "Shared TradingView component must keep bounded reviewed interval support."
  );

  assert.ok(
    command.includes('{ label: "Equities"') &&
      marketNav.includes('{ id: "equities", href: "/markets/equities", label: "Equities" }'),
    "Equities must be discoverable from command and shared market navigation."
  );

  assert.ok(
    styles.includes("@media(max-width:980px)") &&
      styles.includes("@media(max-width:620px)") &&
      styles.includes(":focus-visible") &&
      styles.includes("prefers-reduced-motion"),
    "Equity workspace must preserve responsive, keyboard-focus and reduced-motion behavior."
  );

  assert.ok(
    browser.includes('/markets/equities?exchange=NSE&symbol=INFY&timeframe=weekly') &&
      browser.includes("after-equities.png") &&
      browser.includes("after-mobile-equities.png"),
    "Product browser rehearsal must retain desktop and mobile equity coverage."
  );

  assert.ok(
    pkg.includes('"test:equity-swing-workspace": "node scripts/test-equity-swing-workspace.mjs"') &&
      pkg.includes("npm run test:equity-swing-workspace"),
    "Equity swing regression must be part of npm verify."
  );
  assert.ok(
    ci.includes("npm run test:equity-swing-workspace"),
    "CI must execute the Equity swing regression explicitly."
  );

  console.log(
    "Equity swing tests passed: validated NSE/BSE identities, reviewed TradingView mapping, daily/weekly intervals, workflow handoffs and no-fabricated-quote boundaries verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
