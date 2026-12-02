import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(path, "utf8");
}

const developmentTrader = read("src/app/development/trader/page.tsx");
const developmentOptions = read("src/app/development/options/page.tsx");
const publicTrader = read("src/app/trader/page.tsx");
const optionsWorkspace = read("src/app/options/options-workspace.tsx");
const contextBar = read("src/components/instrument-context-bar.tsx");
const traderWorkspace = read("src/app/trader/trader-workspace.tsx");
const manualPlanner = read("src/app/trader/manual-paper-plan.tsx");
const manualDrafts = read("src/modules/paper-trading/manual-drafts.ts");
const referenceContract = read("src/modules/options/option-paper-plan-reference.ts");
const adapter = read("src/modules/brokers/zerodha-options-workspace.ts");
const brokerWorkspace = read("src/app/development/brokers/page.tsx");

assert(
  developmentTrader.includes("getApprovedDevelopmentAccount") &&
    developmentTrader.includes("verifiedDevelopmentAccessToken") &&
    developmentTrader.includes('invokeZerodhaEdge(') &&
    developmentTrader.includes('"status"') &&
    developmentTrader.includes('"option-chain"') &&
    developmentTrader.includes("parseZerodhaOptionChainSnapshot") &&
    developmentTrader.includes("readZerodhaUserScopedOptionsWorkspace") &&
    developmentTrader.includes("selectZerodhaUserScopedOptionPlanReference") &&
    developmentTrader.includes("freshTotp"),
  "Development Trader handoff must require approved development auth, verified broker status, fresh TOTP, validated Option Chain parsing and the provider-neutral freshness adapter."
);

assert(
  developmentTrader.includes("expiry") &&
    developmentTrader.includes("strike") &&
    developmentTrader.includes("optionSide") &&
    developmentTrader.includes("hasExactOptionContract") &&
    !developmentTrader.includes("params.price") &&
    !developmentTrader.includes("params.source") &&
    !developmentTrader.includes("params.observedAt"),
  "Broker price/provenance must be re-read server-side for the exact contract and never trusted from URL parameters."
);

assert(
  developmentTrader.includes("not an executable quote") &&
    developmentTrader.includes("broker fill") &&
    developmentTrader.includes("order instruction") &&
    developmentTrader.includes('optionsPath="/development/options"') &&
    developmentTrader.includes('traderPath="/development/trader"') &&
    developmentTrader.includes("manualPlanReference={reference}") &&
    developmentTrader.includes("readBrokerWorkflowInstrument(selected.instrument)") &&
    developmentTrader.includes("brokerContractHref(") &&
    developmentTrader.includes("verifiedDerivativeLifecycleHref={verifiedDerivativeLifecycleHref}"),
  "Development Trader must label the broker price as a paper-planning reference, normalize the exact NFO instrument into the existing verified derivative lifecycle, and keep navigation inside the development workflow."
);

assert(
  developmentOptions.includes('traderPath="/development/trader"') &&
    optionsWorkspace.includes('traderPath = "/trader"') &&
    optionsWorkspace.includes("instrumentHref(traderPath, underlying") &&
    optionsWorkspace.includes("traderPath={traderPath}"),
  "Options workspace must default to public Trader while allowing development Option Chain links to route through the development handoff."
);

assert(
  contextBar.includes('traderPath = "/trader"') &&
    contextBar.includes('tool === "trader" ? traderPath') &&
    contextBar.includes("instrumentHref("),
  "Instrument context navigation must default to public Trader and allow only the development Trader destination to be overridden."
);

assert(
  traderWorkspace.includes('optionsPath = "/options"') &&
    traderWorkspace.includes('traderPath = "/trader"') &&
    traderWorkspace.includes("manualPlanReference") &&
    traderWorkspace.includes("verifiedDerivativeLifecycleHref") &&
    traderWorkspace.includes("reference={manualPlanReference}") &&
    traderWorkspace.includes("verifiedDerivativeLifecycleHref={verifiedDerivativeLifecycleHref}") &&
    traderWorkspace.includes("instrumentHref(optionsPath, symbol"),
  "Reusable Trader workspace must keep public defaults while accepting an optional validated manual-plan reference."
);

assert(
  manualPlanner.includes("optionPaperPlanReferenceMatches") &&
    manualPlanner.includes("optionPaperPlanQuantityAligned") &&
    manualPlanner.includes("optionPaperPlanPriceAligned") &&
    manualPlanner.includes("initial?.entry ?? matchingReference?.price ??") &&
    manualPlanner.includes("initial?.quantity ?? matchingReference?.lotSize ??") &&
    manualPlanner.includes("verified lot size") &&
    manualPlanner.includes("verified tick size") &&
    manualPlanner.includes("matchingReference?.tickSize") &&
    manualPlanner.includes("Editable starting reference") &&
    manualPlanner.includes("This only prefills the entry field") &&
    manualPlanner.includes("verifiedDerivativeLifecycleHref.startsWith") &&
    manualPlanner.includes('"/development/brokers?quote=1&contract=1&instrument="') &&
    manualPlanner.includes('"#zerodha-contract-specification"') &&
    manualPlanner.includes("Open verified derivative paper lifecycle") &&
    manualPlanner.includes("Re-checks the exact Kite contract and fresh quote") &&
    manualPlanner.includes("Live orders stay disabled") &&
    manualPlanner.includes("not a fill") &&
    manualPlanner.includes("executable quote") &&
    manualPlanner.includes("verified execution record"),
  "Manual paper planner must use only an exact matching reference as an editable entry prefill, enforce verified lot/tick paper constraints, and expose only a validated internal handoff to the existing derivative paper lifecycle."
);

assert(
  referenceContract.includes("createOptionPaperPlanReference") &&
    referenceContract.includes("optionPaperPlanReferenceMatches") &&
    referenceContract.includes("requireIsoDate") &&
    referenceContract.includes("requireIso8601Timestamp") &&
    referenceContract.includes("optionPaperPlanPriceAligned") &&
    referenceContract.includes("optionPaperPlanQuantityAligned") &&
    referenceContract.includes("reference.lotSize") &&
    referenceContract.includes("reference.tickSize") &&
    referenceContract.includes("reference.instrument") &&
    referenceContract.includes("age must be a non-negative safe integer"),
  "Option paper-plan reference contract must validate identity, price, timestamp and freshness age before entering the client planner."
);

assert(
  adapter.includes("selectZerodhaUserScopedOptionPlanReference") &&
    adapter.includes("if (price === null) return null") &&
    adapter.includes("createOptionPaperPlanReference") &&
    adapter.includes("read.contracts.find") &&
    adapter.includes("contract.lotSize") &&
    adapter.includes("contract.tickSize") &&
    adapter.includes("contract.instrument") &&
    adapter.includes("read.ageMs") &&
    adapter.includes("read.policyReference"),
  "Zerodha adapter must select only the exact fresh LTP and preserve reviewed freshness provenance without bid/ask fallback."
);

for (const forbiddenField of [
  "referencePrice",
  "sourceLabel",
  "observedAt",
  "policyReference",
  "lotSize",
  "tickSize",
  "contractInstrument",
  "executionStatus",
  "fillPrice"
]) {
  assert(
    !manualDrafts.includes(`readonly ${forbiddenField}`) &&
      !manualDrafts.includes(`${forbiddenField}:`),
    "Manual draft persistence must not promote transient broker reference provenance into a verified execution field: " + forbiddenField
  );
}

assert(
  brokerWorkspace.includes('params.contract === "1" && params.quote === "1"') &&
    brokerWorkspace.includes('invokeZerodhaEdge(\n          "instrument-metadata"') &&
    brokerWorkspace.includes("<BrokerDerivativePaperPlan") &&
    brokerWorkspace.includes("<BrokerDerivativePaperMonitor") &&
    brokerWorkspace.includes("<BrokerDerivativePaperPositionLifecycle") &&
    brokerWorkspace.includes('id="zerodha-contract-specification"') &&
    brokerWorkspace.includes("Live order submission stays disabled"),
  "The verified lifecycle handoff destination must re-read exact contract metadata and market evidence before exposing the existing simulated derivative plan/mark/position lifecycle."
);

assert(
  !publicTrader.includes("invokeZerodhaEdge") &&
    !publicTrader.includes("readZerodhaUserScopedOptionsWorkspace") &&
    !publicTrader.includes("selectZerodhaUserScopedOptionPlanReference") &&
    !publicTrader.includes("verifiedDerivativeLifecycleHref"),
  "Public /trader must remain independent of private user-scoped Zerodha data."
);

for (const source of [
  developmentTrader,
  traderWorkspace,
  manualPlanner,
  referenceContract
]) {
  for (const forbidden of [
    "submitOrder(",
    "placeOrder(",
    "modifyOrder(",
    "cancelOrder(",
    "executeAtomically(",
    "setInterval(",
    "Math.random("
  ]) {
    assert(
      !source.includes(forbidden),
      "Zerodha option-to-Trader handoff must remain execution/polling free: " + forbidden
    );
  }
}

console.log(
  "Zerodha Options-to-Trader handoff contract tests passed: server-refreshed exact contract reference, public-route isolation, development navigation, editable non-fill prefill, verified lot/tick paper constraints, validated derivative-lifecycle handoff, transient provenance and no-order/no-polling boundaries verified."
);
