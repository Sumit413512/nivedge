import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const page = readFileSync("src/app/options/page.tsx", "utf8");
const workspace = readFileSync(
  "src/app/options/options-workspace.tsx",
  "utf8"
);
const styles = readFileSync(
  "src/app/options/options-workspace.module.css",
  "utf8"
);
const readModel = readFileSync(
  "src/modules/options/option-chain-read-model.ts",
  "utf8"
);
const optionsMarketData = readFileSync(
  "src/domain/options-market-data.ts",
  "utf8"
);
const selection = readFileSync("src/modules/options/workspace-selection.ts", "utf8");
const instrumentContext = readFileSync("src/modules/options/instrument-context.ts", "utf8");
const presentation = readFileSync(
  "src/modules/options/option-chain-presentation.ts",
  "utf8"
);
const publicRuntime = readFileSync(
  "src/modules/options/public-options-runtime.ts",
  "utf8"
);

assert(
  page.includes("createPublicOptionsRuntime") &&
    page.includes("readPublicOptionsWorkspace") &&
    page.includes("<OptionsWorkspace model={model}") &&
    publicRuntime.includes('usageSurface: "public_product"') &&
    publicRuntime.includes("platform_redistribution"),
  "Options route must render through the entitlement-gated public market runtime."
);

for (const underlying of ["NIFTY", "BANKNIFTY", "FINNIFTY"]) {
  assert(
    optionsMarketData.includes(`"${underlying}"`),
    `Canonical Options domain is missing supported underlying ${underlying}.`
  );
}

assert(
  readModel.includes("indianOptionsUnderlyings") &&
    workspace.includes("model.supportedUnderlyings.map") &&
    workspace.includes('optionsPath = "/options"') &&
    workspace.includes("instrumentHref(optionsPath, item)"),
  "Options UI/read model must consume the centralized supported-underlying registry and default navigation to the public /options route without duplicating a client list."
);

for (const field of [
  "underlyingPrice",
  "indiaVix",
  "putCallRatio",
  "maxPain",
  "atmImpliedVolatility",
  "strikes"
]) {
  assert(
    readModel.includes(`readonly ${field}`),
    `Options read model is missing field ${field}.`
  );
}

for (const field of [
  "openInterest",
  "changeInOpenInterest",
  "impliedVolatility",
  "delta",
  "gamma",
  "theta",
  "vega"
]) {
  assert(
    optionsMarketData.includes(`readonly ${field}`),
    `Canonical option leg contract is missing ${field}.`
  );
}

assert(
  readModel.includes("marketDataConnected: false") &&
    readModel.includes("brokerConnected: false") &&
    readModel.includes('createDisconnectedOptionsSnapshot("NIFTY")') &&
    selection.includes("underlyingPrice: null") &&
    selection.includes("strikes: []"),
  "Disconnected options read model must fail closed with null market fields and an empty chain."
);

assert(
  workspace.includes("Option Chain prices are unavailable.") &&
    workspace.includes("does not show fake sample prices") &&
    workspace.includes("Market data unavailable") &&
    workspace.includes("Not connected"),
  "Options UI must expose honest disconnected states without fake market or broker data."
);

assert(
  optionsMarketData.includes("export const maxOptionChainStrikes = 1024") &&
    presentation.includes("defaultOptionChainVisibleRows = 81") &&
    workspace.includes("selectOptionChainPresentationWindow") &&
    workspace.includes("chainPresentation.rows.map") &&
    workspace.includes("Show all") &&
    workspace.includes('aria-controls="option-chain-table"'),
  "Option Chain must bound provider payloads and render large chains through an explicit contextual presentation window with a user-controlled full expansion."
);

assert(
  workspace.includes("OI") &&
    workspace.includes("Chg OI") &&
    workspace.includes("Volume") &&
    workspace.includes("IV") &&
    workspace.includes("Delta") &&
    workspace.includes("Strike"),
  "Option chain must expose familiar Indian options columns."
);

assert(
  instrumentContext.includes('export type OptionSide = "call" | "put"') &&
    instrumentContext.includes('query.set("option", optionSide)') &&
    workspace.includes('side="call"') &&
    workspace.includes('side="put"') &&
    workspace.includes("Source") &&
    workspace.includes("Freshness"),
  "Call/put contract identity, source and freshness must carry from the Option Chain into paper planning."
);

assert(
  workspace.includes("India VIX") &&
    workspace.includes("PCR") &&
    workspace.includes("Max Pain") &&
    workspace.includes("ATM IV"),
  "Options workspace must reserve familiar summary metrics without fabricating values."
);

for (const forbidden of [
  "fetch(",
  "submitOrder(",
  "createClient(",
  "supabase.",
  "service_role",
  "Math.random("
]) {
  assert(
    !workspace.includes(forbidden) &&
      !page.includes(forbidden) &&
      !readModel.includes(forbidden) &&
      !selection.includes(forbidden),
    `Options presentation/read-model boundary must not activate provider/database behavior or generate fake data: ${forbidden}`
  );
}

assert(
  styles.includes(".chainPanel") &&
    styles.includes(".chainTable") &&
    styles.includes(".underlyingTabs") &&
    styles.includes(".emptyChain") &&
    workspace.indexOf('className={styles.emptyChain}') > workspace.indexOf('</table>') &&
    styles.includes("@media (max-width: 620px)"),
  "Options workspace must keep dedicated responsive chain styling and keep the empty explanation outside the wide table."
);

console.log(
  "Options workspace tests passed: centralized India-first underlyings, normalized read model, chain structure, disconnected-data honesty and provider isolation verified."
);
