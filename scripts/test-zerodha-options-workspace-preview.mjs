import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(path, "utf8");
}

const route = read("src/app/development/options/page.tsx");
const routeStyles = read("src/app/development/options/options-preview.module.css");
const adapter = read("src/modules/brokers/zerodha-options-workspace.ts");
const optionsWorkspace = read("src/app/options/options-workspace.tsx");
const contextBar = read("src/components/instrument-context-bar.tsx");
const publicOptionsPage = read("src/app/options/page.tsx");
const publicReadModel = read("src/modules/options/option-chain-read-model.ts");
const publicRuntime = read("src/modules/options/public-options-runtime.ts");
const brokerPage = read("src/app/development/brokers/page.tsx");
const normalizedRoute = route.replace(/\s+/g, " ");

assert(
  route.includes("getApprovedDevelopmentAccount") &&
    route.includes("verifiedDevelopmentAccessToken") &&
    route.includes('invokeZerodhaEdge(') &&
    route.includes('"status"') &&
    route.includes('"option-chain"') &&
    route.includes("parseZerodhaOptionChainSnapshot") &&
    route.includes("readZerodhaUserScopedOptionsWorkspace") &&
    route.includes("freshTotp") &&
    route.includes('optionsPath="/development/options"') &&
    route.includes('traderPath="/development/trader"') &&
    route.includes('brokerPath="/development/brokers"'),
  "Development Options preview must stay behind approved development auth, fresh TOTP, verified broker status and the validated Zerodha snapshot adapter."
);

assert(
  normalizedRoute.includes("not a platform-wide licensed") &&
    normalizedRoute.includes("does not claim complete strike coverage") &&
    normalizedRoute.includes("does not unlock PCR or Max Pain") &&
    normalizedRoute.includes("Live orders disabled") &&
    normalizedRoute.includes("No persistence"),
  "Development Options preview must state the private, bounded, no-persistence and no-order market-data boundary."
);

assert(
  adapter.includes('coverage !== "partial_or_unknown"') &&
    adapter.includes('orderSubmission !== "disabled"') &&
    adapter.includes('persistence !== "none"') &&
    adapter.includes("snapshot.account !== expectedAccount") &&
    adapter.includes("validateContractPairs") &&
    adapter.includes("call.lotSize !== put.lotSize") &&
    adapter.includes("call.tickSize !== put.tickSize") &&
    adapter.includes("completenessEvidence: null") &&
    adapter.includes("maxAgeMs: 30_000") &&
    adapter.includes("maxFutureSkewMs: 1_000") &&
    adapter.includes("createOptionsWorkspaceFromFreshSnapshot(read, true)"),
  "Zerodha Options adapter must enforce account binding, exact quote/contract-window sizing, bounded coverage, freshness, no completeness upgrade, no persistence and broker-connected projection."
);

assert(
  optionsWorkspace.includes('optionsPath = "/options"') &&
    optionsWorkspace.includes('traderPath = "/trader"') &&
    optionsWorkspace.includes('brokerPath = "/brokers"') &&
    optionsWorkspace.includes("instrumentHref(optionsPath, item)") &&
    optionsWorkspace.includes("instrumentHref(traderPath, underlying") &&
    optionsWorkspace.includes("optionsPath={optionsPath}") &&
    optionsWorkspace.includes("traderPath={traderPath}") &&
    contextBar.includes('optionsPath = "/options"') &&
    contextBar.includes('traderPath = "/trader"') &&
    contextBar.includes('tool === "options" ? optionsPath') &&
    contextBar.includes('tool === "trader" ? traderPath') &&
    contextBar.includes("instrumentHref("),
  "Reusable Options navigation must default to public routes while allowing the development-only preview to keep Option Chain navigation inside development."
);

assert(
  publicOptionsPage.includes("createPublicOptionsRuntime") &&
    publicOptionsPage.includes("readPublicOptionsWorkspace") &&
    publicRuntime.includes('usageSurface: "public_product"') &&
    publicRuntime.includes("platform_redistribution") &&
    publicRuntime.includes("market_data_provider_unconfigured") &&
    publicReadModel.includes("marketDataConnected: false") &&
    publicReadModel.includes("brokerConnected: false") &&
    !publicOptionsPage.includes("invokeZerodhaEdge") &&
    !publicOptionsPage.includes("readZerodhaUserScopedOptionsWorkspace"),
  "Public /options must remain fail-closed behind the public entitlement runtime and must not consume user-scoped broker data as a platform market-data feed."
);

assert(
  brokerPage.includes("Open full Options workspace preview") &&
    brokerPage.includes('"/development/options?symbol="') &&
    brokerPage.includes("Live order submission remains disabled"),
  "Development broker controls must link the validated Option Chain workflow into the development Options preview without changing the no-order boundary."
);

assert(
  routeStyles.includes(".boundary") &&
    routeStyles.includes(".badges") &&
    routeStyles.includes(".error"),
  "Development Options preview must expose visible provenance and failure-state styling."
);

for (const source of [route, adapter]) {
  for (const forbidden of [
    "submitOrder(",
    "placeOrder(",
    "modifyOrder(",
    "cancelOrder(",
    "setInterval(",
    "Math.random("
  ]) {
    assert(
      !source.includes(forbidden),
      "Development Zerodha Options preview must remain polling/execution free: " + forbidden
    );
  }
}

console.log(
  "Development Zerodha Options preview contract tests passed: approved-dev auth, fresh-TOTP broker gating, account-bound partial snapshots, provider-neutral freshness projection, public /options separation, development navigation and no-order/no-persistence boundaries verified."
);
