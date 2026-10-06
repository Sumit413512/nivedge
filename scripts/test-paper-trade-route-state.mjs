import { existsSync, readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const component = readFileSync(
  "src/components/paper-trading/paper-trade-route-state.tsx",
  "utf8"
);
const styles = readFileSync(
  "src/components/paper-trading/paper-trade-route-state.module.css",
  "utf8"
);
const barrel = readFileSync(
  "src/components/paper-trading/index.ts",
  "utf8"
);

assert(
  component.includes("PaperTradePortfolioRouteState") &&
    component.includes("PaperTradeDetailRouteState"),
  "Paper Trade route-state layer must expose list and detail state renderers."
);

assert(
  component.includes('result.reason === "environment_unverified"') &&
    component.includes("Paper Trades are not available yet.") &&
    component.includes("Paper Trade storage is not connected yet."),
  "Persistence states must distinguish unverified environment from unconfigured storage."
);

assert(
  component.includes(
    "Your paper-trade history will not be loaded from an unverified source."
  ) &&
    component.includes(
      "No sample trades or made-up P&L are shown instead."
    ),
  "Persistence failure UI must fail closed without fake portfolio data."
);

assert(
  component.includes("Current market price is unavailable.") &&
    component.includes("Open-trade current P&amp;L stays hidden") &&
    component.includes("Closed results and existing paper history remain unchanged.") &&
    component.includes("History still available"),
  "Market-data unavailable state must hide current P&L while preserving real history."
);

assert(
  component.includes("Paper trade not found.") &&
    component.includes(
      "We could not find this paper trade. Check the link or return to your"
    ) &&
    component.includes("No account or trade details are revealed by this state."),
  "Detail not-found state must remain neutral and must not reveal ownership/existence details."
);

assert(
  component.includes("<PaperTradeListView portfolio={result.portfolio} />") &&
    component.includes("<PaperTradeDetailView trade={result.trade} />"),
  "Ready states must reuse the established Paper Trade list/detail views."
);

const exactBoundary = "PAPER / SIMULATED — NO BROKER EXECUTION";
assert(
  component.split(exactBoundary).length >= 3,
  "Paper Trade blocked/not-found states must preserve the exact simulation boundary."
);

assert(
  barrel.includes('export * from "./paper-trade-route-state";'),
  "Paper Trade route-state component must be exported from the stable component boundary."
);

assert(
  styles.includes("@media (max-width: 620px)") &&
    styles.includes(".stateCard") &&
    styles.includes(".notice"),
  "Paper Trade route states must include dedicated responsive styling."
);

for (const forbidden of [
  "createClient(",
  "supabase.",
  "fetch(",
  "submitOrder(",
  "getVerifiedIdentity",
  "requireVerifiedIdentity",
  "cookies(",
  "headers(",
  "Date.now",
  "Math.random",
  "Request failed",
  "Evidence passport",
  "Expert provenance",
  "Decision intelligence"
]) {
  assert(
    !component.toLowerCase().includes(forbidden.toLowerCase()),
    `Paper Trade route-state presentation must not activate runtime concerns or expose jargon: ${forbidden}`
  );
}

assert(
  !existsSync("src/app/paper-trades") &&
    !existsSync("src/app/paper-trades/page.tsx"),
  "Paper Trades production route must remain unmounted until the persistence/auth gate is satisfied."
);

console.log(
  "Paper Trade route-state tests passed: storage gates, market-data fallback, non-leaky not-found state, responsive presentation, paper-only boundary and unmounted-route safety verified."
);
