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

assert(
  page.includes("readOptionsWorkspace") &&
    page.includes("<OptionsWorkspace model={model}"),
  "Options route must render from the controlled options read model."
);

for (const underlying of ["NIFTY", "BANKNIFTY", "FINNIFTY"]) {
  assert(
    readModel.includes(`"${underlying}"`),
    `Options read model is missing supported underlying ${underlying}.`
  );
}

assert(
  workspace.includes("model.supportedUnderlyings.map") &&
    workspace.includes("setUnderlying(item)"),
  "Options client must render underlyings from the server-supplied contract instead of duplicating a separate client list."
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
    readModel.includes(`readonly ${field}`),
    `Option leg quote contract is missing ${field}.`
  );
}

assert(
  readModel.includes("marketDataConnected: false") &&
    readModel.includes("brokerConnected: false") &&
    readModel.includes("underlyingPrice: null") &&
    readModel.includes("strikes: []"),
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
  workspace.includes("OI") &&
    workspace.includes("Chg OI") &&
    workspace.includes("Volume") &&
    workspace.includes("IV") &&
    workspace.includes("Delta") &&
    workspace.includes("Strike"),
  "Option chain must expose familiar Indian options columns."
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
      !readModel.includes(forbidden),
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
  "Options workspace tests passed: normalized read model, India-first chain structure, disconnected-data honesty and provider isolation verified."
);
