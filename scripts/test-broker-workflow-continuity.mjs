import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-broker-workflow-context-"));

try {
  const tsc = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compilation = spawnSync(tsc, [
    "src/modules/brokers/workflow-context.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", tempDir,
    "--lib", "ES2022,DOM",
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
  const {
    readBrokerWorkflowInstrument,
    brokerWorkflowHref,
    brokerQuoteHref,
    brokerContractHref,
    brokerChartSupported
  } = require(join(tempDir, "modules", "brokers", "workflow-context.js"));

  const infy = readBrokerWorkflowInstrument("nse:infy");
  assert.deepEqual(infy, { exchange: "NSE", symbol: "INFY", instrument: "NSE:INFY" });
  assert.equal(brokerChartSupported(infy), true);
  assert.equal(
    brokerWorkflowHref("/trader", infy, "#paper-trade"),
    "/trader?broker=NSE%3AINFY#paper-trade"
  );
  assert.equal(
    brokerWorkflowHref("/research", infy),
    "/research?broker=NSE%3AINFY"
  );
  assert.equal(
    brokerQuoteHref("NSE", "INFY"),
    "/development/brokers?sync=1&quote=1&instrument=NSE%3AINFY#zerodha-market-depth"
  );
  assert.equal(
    brokerContractHref("NFO", "NIFTY26DEC25000CE"),
    "/development/brokers?quote=1&contract=1&instrument=NFO%3ANIFTY26DEC25000CE#zerodha-contract-specification"
  );

  const option = readBrokerWorkflowInstrument("NFO:NIFTY26DEC25000CE");
  assert.equal(option?.exchange, "NFO");
  assert.equal(brokerChartSupported(option), false);

  for (const invalid of [
    undefined,
    ["NSE:INFY"],
    "UNSAFE:INFY",
    "NSE:<script>",
    "NSE:INFY:EXTRA",
    ":INFY",
    "NSE:"
  ]) {
    assert.equal(readBrokerWorkflowInstrument(invalid), undefined);
  }

  const brokerPage = readFileSync("src/app/development/brokers/page.tsx", "utf8");
  const traderPage = readFileSync("src/app/trader/page.tsx", "utf8");
  const traderWorkspace = readFileSync("src/app/trader/trader-workspace.tsx", "utf8");
  const researchPage = readFileSync("src/app/research/page.tsx", "utf8");
  const researchNavigation = readFileSync("src/modules/marketplace/research-navigation.ts", "utf8");
  const contextBar = readFileSync("src/components/broker-instrument-context-bar.tsx", "utf8");
  const brokerPlanner = readFileSync("src/app/trader/broker-manual-paper-plan.tsx", "utf8");
  const brokerPaperTrades = readFileSync("src/app/paper-trades/broker-session-drafts.tsx", "utf8");
  const derivativePlanner = readFileSync("src/app/development/brokers/broker-derivative-paper-plan.tsx", "utf8");
  const derivativeDrafts = readFileSync("src/app/paper-trades/broker-derivative-session-drafts.tsx", "utf8");
  const derivativeMonitor = readFileSync("src/app/development/brokers/broker-derivative-paper-monitor.tsx", "utf8");
  const derivativeLifecycle = readFileSync("src/app/development/brokers/broker-derivative-paper-position-lifecycle.tsx", "utf8");
  const derivativePositions = readFileSync("src/app/paper-trades/broker-derivative-session-positions.tsx", "utf8");
  const liveStream = readFileSync("src/app/development/brokers/zerodha-live-stream.tsx", "utf8");

  assert(
    brokerPage.includes("readBrokerWorkflowInstrument") &&
      brokerPage.includes('brokerWorkflowHref("/trader"') &&
      brokerPage.includes('brokerWorkflowHref("/research"') &&
      brokerPage.includes("Paper plan") &&
      brokerPage.includes("Quote") &&
      brokerPage.includes("brokerContractHref") &&
      brokerPage.includes("Contract"),
    "Broker portfolio rows must expose validated quote, contract, chart, research and paper-plan handoffs."
  );

  assert(
    traderPage.includes("readBrokerWorkflowInstrument(params.broker)") &&
      traderPage.includes("brokerInstrument ? undefined : readUnderlying(params.symbol)") &&
      traderPage.includes("item.market.toUpperCase() === brokerInstrument.exchange") &&
      traderPage.includes("matching.find(item => item.versionId === params.idea)"),
    "Trader entry must validate broker context independently, match published setups by exact symbol + market and reject idea IDs outside that context."
  );

  assert(
    traderWorkspace.includes("BrokerInstrumentContextBar") &&
      traderWorkspace.includes("brokerInstrument?.symbol") &&
      traderWorkspace.includes("brokerInstrument?.exchange") &&
      traderWorkspace.includes("No eligible published setup currently matches") &&
      traderWorkspace.includes("will not invent research, direction, entry, stop or target") &&
      traderWorkspace.includes("BrokerManualPaperPlan") &&
      traderWorkspace.includes("brokerManualDraftSupported") &&
      traderWorkspace.includes('brokerWorkflowHref("/research", brokerInstrument)'),
    "Trader workspace must retain broker context, use reviewed chart mapping and fail closed when no eligible setup exists."
  );

  assert(
    researchPage.includes("readBrokerWorkflowInstrument(params.broker)") &&
      researchPage.includes("BrokerInstrumentContextBar") &&
      researchPage.includes("item.opportunity.instrument.market.toUpperCase() === brokerInstrument.exchange") &&
      researchPage.includes('name="broker" value={brokerInstrument.instrument}'),
    "Research must scope broker-linked records by exact market + symbol and retain broker context through comparison."
  );

  assert(
    researchNavigation.includes("context?.brokerInstrument") &&
      researchNavigation.includes('query.set("broker", context.brokerInstrument.instrument)') &&
      researchNavigation.includes('query.set("idea", opportunity.versionId)'),
    "Research-to-paper handoff must retain both broker instrument identity and published idea identity."
  );

  for (const label of ["Broker-linked instrument", "Quote &amp; Depth", "Chart &amp; Plan", "Research", "Paper Trades", "Read + paper", "No broker order sent"]) {
    assert(contextBar.includes(label), "Broker context rail is missing: " + label);
  }

  assert(
    contextBar.includes("brokerContractHref") &&
      contextBar.includes("Contract &amp; Plan") &&
      contextBar.includes("Verified lot/tick planner"),
    "NFO/BFO broker context rail must route planning back through verified contract metadata."
  );

  assert(
    brokerPlanner.includes("Manual broker-linked cash planner") &&
      brokerPlanner.includes("does not claim a published setup exists") &&
      brokerPlanner.includes("if (!supported) return null") &&
      brokerPlanner.includes("saveBrokerManualDraft") &&
      brokerPlanner.includes('brokerWorkflowHref("/paper-trades", instrument)') &&
      brokerPaperTrades.includes("Broker-linked draft desk") &&
      brokerPaperTrades.includes("not Zerodha orders") &&
      brokerPaperTrades.includes("exportBrokerManualDrafts") &&
      brokerPaperTrades.includes("importBrokerManualDrafts"),
    "Broker-linked NSE/BSE cash context must support a separate session-only manual paper-draft path without masquerading as published research."
  );

  assert(
    brokerPage.includes("BrokerDerivativePaperPlan") &&
      brokerPage.includes("readBrokerDerivativeContract") &&
      derivativePlanner.includes("Verified broker-linked derivative planner") &&
      derivativePlanner.includes("actual Kite lot size and tick size") &&
      derivativePlanner.includes("saveBrokerDerivativeDraft") &&
      derivativePlanner.includes("does not calculate or claim broker margin") &&
      derivativeDrafts.includes("Broker-linked NFO/BFO paper drafts") &&
      derivativeDrafts.includes("instrument token") &&
      derivativeDrafts.includes("exportBrokerDerivativeDrafts") &&
      derivativeDrafts.includes("Re-verify contract"),
    "NFO/BFO broker context must use exact provider contract metadata for a separate paper-only derivative workflow."
  );

  assert(
    brokerPage.includes("BrokerDerivativePaperMonitor") &&
      brokerPage.includes("instrumentToken: marketQuote.quote.instrumentToken") &&
      derivativeMonitor.includes("Paper mark monitor") &&
      derivativeMonitor.includes("readZerodhaMarketTickEventDetail") &&
      derivativeMonitor.includes("detail.instrument !== contract.instrument") &&
      derivativeMonitor.includes("detail.instrumentToken !== contract.instrumentToken") &&
      derivativeMonitor.includes("does not prove an entry fill") &&
      derivativeMonitor.includes("No automatic paper fill or exit is created") &&
      !derivativeMonitor.includes("new WebSocket") &&
      !derivativeMonitor.includes("sessionStorage.setItem") &&
      liveStream.includes("zerodhaMarketTickEventName") &&
      liveStream.includes("window.dispatchEvent(new CustomEvent") &&
      liveStream.includes('orderSubmission: "disabled"') &&
      liveStream.includes('persistence: "none"'),
    "Derivative paper monitoring must reuse the existing normalized Zerodha stream, bind exact provider identity and remain scenario-only."
  );

  assert(
    brokerPage.includes("BrokerDerivativePaperPositionLifecycle") &&
      derivativeLifecycle.includes("Explicit simulated lifecycle") &&
      derivativeLifecycle.includes("openSessionBrokerDerivativePaperPosition") &&
      derivativeLifecycle.includes("closeSessionBrokerDerivativePaperPosition") &&
      derivativeLifecycle.includes("no more than 25 seconds old") &&
      derivativeLifecycle.includes("Stop/target crossings never close anything automatically") &&
      derivativeLifecycle.includes("No Zerodha order, broker position, margin reservation or durable account record was created") &&
      derivativePositions.includes("Simulated derivative positions") &&
      derivativePositions.includes("not Zerodha positions, fills, orders, margin records") &&
      derivativePositions.includes("immutable plan snapshot"),
    "Derivative broker marks may create session-only simulated positions only through explicit fresh-evidence user actions, never broker or durable-account state."
  );

  const combined = [traderPage, traderWorkspace, researchPage, researchNavigation, contextBar, brokerPlanner, brokerPaperTrades, derivativePlanner, derivativeDrafts, derivativeMonitor, derivativeLifecycle, derivativePositions, liveStream].join("\n");
  for (const forbidden of ["submitOrder(", "place_order", "modify_order", "cancel_order", "guaranteed return", "sure-shot"]) {
    assert(!combined.toLowerCase().includes(forbidden.toLowerCase()), "Broker workflow continuity activated prohibited behavior: " + forbidden);
  }

  console.log("Broker workflow continuity tests passed: validated exchange:symbol parsing, safe portfolio handoffs, reviewed chart context, exact research matching, paper-plan identity continuity and no broker execution verified.");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
