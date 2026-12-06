import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const workspace = readFileSync(
  "src/app/trader/trader-workspace.tsx",
  "utf8"
);
const productBrowser = readFileSync(
  "scripts/product-rehearsal/test-browser.mjs",
  "utf8"
);
const page = readFileSync(
  "src/app/trader/page.tsx",
  "utf8"
);
const projection = readFileSync(
  "src/modules/trader/workspace-read-model.ts",
  "utf8"
);
const header = readFileSync(
  "src/components/site-header.tsx",
  "utf8"
);
const errorRoute = readFileSync(
  "src/app/trader/error.tsx",
  "utf8"
);
const traderStyles = readFileSync(
  "src/app/trader/trader-workspace.module.css",
  "utf8"
);
const globalStyles = readFileSync(
  "src/app/globals.css",
  "utf8"
);
const brokerManualPlanner = readFileSync(
  "src/app/trader/broker-manual-paper-plan.tsx",
  "utf8"
);

assert(
  header.includes('["Markets", "/markets"]'),
  "Primary navigation must expose the trader workspace using trader-familiar language."
);

assert(
  page.includes("readTraderWorkspaceOpportunities"),
  "Trader route must use the controlled trader read projection."
);

assert(
  projection.includes("createPublicMarketplaceReadModel"),
  "Trader projection must reuse the controlled public marketplace read model."
);

assert(
  projection.includes("never fabricates price") ||
    projection.includes("never fabricates price,"),
  "Trader projection must document the no-fabricated-market-data boundary."
);

assert(
  projection.includes("legalName") &&
    projection.includes("publicationPermission") &&
    projection.includes("registrationLastVerifiedAt") &&
    projection.includes("registrationValidFrom") &&
    projection.includes("registrationValidUntil"),
  "Trader projection must expose only available public expert provenance needed by the decision workspace."
);

assert(
  workspace.includes("Expert details") &&
    workspace.includes("Registration number") &&
    workspace.includes("Can publish") &&
    workspace.includes("Registration and publishing status") &&
    workspace.includes(
      "do not guarantee profit"
    ) &&
    workspace.includes(
      'href={`/experts/${selected.expert.publicSlug}`}'
    ),
  "Selected setups must expose simple expert/source details without converting registration metadata into a performance claim."
);

assert(
  !workspace.toLowerCase().includes("verified expert") &&
    !workspace.toLowerCase().includes("trusted expert"),
  "Trader provenance must not collapse regulatory metadata into generic trust or performance badges."
);

assert(
  workspace.includes("expertSearchFields") &&
    workspace.includes("opportunity.expert.legalName") &&
    workspace.includes("opportunity.expert.registrationNumber") &&
    workspace.includes("opportunity.expert.sourceLabel ??"),
  "Trader search must support public expert provenance without adding a second disconnected search model."
);

assert(
  workspace.includes(
    "PAPER / SIMULATED — NO BROKER EXECUTION"
  ),
  "Trader paper workflow must retain the exact simulation-only label."
);

assert(
  workspace.includes("This form prepares only a simulated") &&
    workspace.includes("does not call a broker"),
  "Paper-plan form must explicitly state that it cannot call a broker."
);

assert(
  workspace.includes("Find a trade. Check the risk. Plan it.") &&
    workspace.includes("Why this setup?") &&
    workspace.includes("Where should the trade be stopped?") &&
    workspace.includes("Trade timeline"),
  "Trader workspace must retain the setup-first trading hierarchy without removing source/risk detail."
);

assert(
  workspace.includes("No trade setups match this view.") &&
    workspace.includes("No source records are available.") &&
    workspace.includes("Market feed not connected"),
  "Trader workspace must retain deliberate empty/insufficient/unavailable states."
);

assert(
  !workspace.includes("Request failed") &&
    !errorRoute.includes("Request failed"),
  "Trader UX must not expose raw Request failed messaging."
);

for (const forbidden of [
  "Supabase health",
  "worker lease",
  "internal queue",
  "webhook",
  "provider HTTP diagnostics",
  "database migration",
  "reconciliation internals"
]) {
  assert(
    !workspace.toLowerCase().includes(forbidden.toLowerCase()) &&
      !errorRoute.toLowerCase().includes(forbidden.toLowerCase()),
    `Trader UI leaked admin/operations terminology: ${forbidden}`
  );
}

for (const forbidden of [
  "guaranteed call",
  "winning call",
  "sure-shot",
  "sure shot"
]) {
  assert(
    !workspace.toLowerCase().includes(forbidden),
    `Trader UI contains prohibited hype language: ${forbidden}`
  );
}

for (const forbidden of ["submitOrder(", "executeAtomically(", "fetch(", "createClient(", "supabase."]) {
  assert(!brokerManualPlanner.includes(forbidden), "Manual broker paper planner must not activate provider or persistence behavior: " + forbidden);
}

for (const forbidden of [
  "submitOrder(",
  "executeAtomically(",
  "fetch(",
  "createClient(",
  "supabase."
]) {
  assert(
    !workspace.includes(forbidden) &&
      !page.includes(forbidden),
    `Trader presentation layer must not activate provider/persistence behavior: ${forbidden}`
  );
}

assert(
  workspace.includes('value: "Unavailable"') &&
    workspace.includes("No trader market feed is active"),
  "Disconnected market context must fail closed instead of displaying fabricated index values."
);

assert(
  workspace.includes("page session only") &&
    workspace.includes("Saved Ideas") &&
    workspace.includes("savedIdeaIds") &&
    workspace.includes("toggleSavedIdea") &&
    !workspace.includes(">Watchlist<") &&
    !workspace.includes('"watchlist", "Watchlist"'),
  "Session-local research selections must be labelled Saved Ideas so they cannot be confused with the persistent market watchlist."
);
assert(
  productBrowser.includes('getByText("Saved Ideas", { exact: true })') &&
    productBrowser.includes('getByText("Watchlist", { exact: true }).count()'),
  "Product browser rehearsal must verify Saved Ideas and reject the old Trader Watchlist label."
);

assert(
  workspace.includes('optionsPath = "/options"') &&
    workspace.includes('instrumentHref(optionsPath, symbol, expiry, "", strike, optionSide)') &&
    workspace.includes("Equity swing") &&
    workspace.includes('href="/markets/crypto"') &&
    workspace.includes("Live spot") &&
    workspace.includes("Forex") &&
    workspace.includes('"/brokers"') &&
    workspace.includes("brokerQuoteHref"),
  "Trader workspace must expose the staged market switcher and broker-management or broker-context shortcut."
);

assert(
  workspace.includes("TradingViewAdvancedChart") &&
    workspace.includes("resolveTradingViewSymbol") &&
    workspace.includes("TradingView · external data") &&
    workspace.includes("No reviewed external chart mapping for this instrument.") &&
    workspace.includes('aria-labelledby="chart-title"') &&
    traderStyles.includes(".chartPanel") &&
    traderStyles.includes(".chartEmpty") &&
    traderStyles.includes(".chartSide"),
  "Trader chart must use the reviewed external provider mapping and still fail closed for unsupported instruments."
);

assert(
  traderStyles.includes(".marketDock") &&
    traderStyles.includes(".marketTabs") &&
    traderStyles.includes(".connectionShortcut"),
  "Stage-2 market navigation must use dedicated trader-workspace styling."
);

assert(
  traderStyles.includes("@media (max-width: 720px)") &&
    traderStyles.includes("grid-template-columns: repeat(2, minmax(0, 1fr))") &&
    traderStyles.includes(".marketTabs a,") &&
    traderStyles.includes("min-width: 0"),
  "Mobile market switcher must show all staged markets in a two-column grid without forcing horizontal-only discovery."
);

assert(
  workspace.includes('import dynamic from "next/dynamic"') &&
    workspace.includes('import("./manual-paper-plan")') &&
    workspace.includes('import("./broker-manual-paper-plan")') &&
    !workspace.includes('import { ManualPaperPlan } from "./manual-paper-plan"') &&
    !workspace.includes('import { BrokerManualPaperPlan } from "./broker-manual-paper-plan"'),
  "Conditional manual paper planners must stay behind separate lazy chunks so default Trader does not eagerly load their client code."
);

assert(
  workspace.includes("BrokerManualPaperPlan") &&
    workspace.includes("brokerManualDraftSupported") &&
    workspace.includes("will not invent research, direction, entry, stop or target") &&
    brokerManualPlanner.includes("Manual broker-linked cash planner") &&
    brokerManualPlanner.includes("No market price, fill, broker order or account position was created."),
  "Broker-linked cash instruments must have an explicitly manual session-only planner without converting absent research into a setup."
);

assert(
  workspace.includes("SessionPaperDraft") &&
    workspace.includes("paperDrafts") &&
    workspace.includes(
      "PLAN ONLY — NO SIMULATED FILL / NO BROKER EXECUTION"
    ) &&
    workspace.includes("No simulated fill or broker order was created."),
  "Paper planning must retain structured session-local drafts without representing them as fills or broker orders."
);

assert(
  workspace.includes("positiveIntegerFromInput") &&
    workspace.includes("paperPlanValidationIssue") &&
    workspace.includes("hasPaperPlanInput") &&
    workspace.includes("styles.paperValidation") &&
    workspace.includes(
      "For a long paper trade, stop loss must be below"
    ) &&
    workspace.includes(
      "For a short paper trade, stop loss must be above"
    ),
  "Paper draft validation must require whole-number quantity, direction-consistent stop semantics and visible validation feedback."
);

assert(
  workspace.includes('createPaperTradePlan') &&
    workspace.includes('buildPaperTradePlanPreview') &&
    workspace.includes('notional: validatedPlan.notional') &&
    !workspace.includes('Math.abs(entry - stop) * quantity'),
  "Trader paper-plan financial calculations must use the shared domain instead of duplicating P&L/risk arithmetic in React."
);

assert(
  workspace.includes("Paper plan saved") &&
    workspace.includes(
      "No market price, simulated fill, broker order or position"
    ),
  "Trader timeline must distinguish saved paper planning from broker or simulated execution."
);

assert(
  workspace.includes(
    "selectedVersionId ===\n                          draft.opportunityVersionId"
  ) &&
    workspace.includes("loadPaperDraftInputs(null)"),
  "Removing the selected paper draft must clear its visible form inputs so deleted state is not misleading."
);

assert(
  traderStyles.includes(".paperDraftReview") &&
    traderStyles.includes(".paperDraftBoundary") &&
    traderStyles.includes(".paperDraftFacts"),
  "Paper draft review must have dedicated responsive trader styling."
);

assert(
  traderStyles.includes(".provenancePanel") &&
    traderStyles.includes(".provenanceFacts") &&
    traderStyles.includes(".provenanceBoundary") &&
    traderStyles.includes(".provenanceLink"),
  "Expert details must retain dedicated responsive styling."
);

assert(
  traderStyles.includes("@media (max-width: 620px)") &&
    traderStyles.includes("grid-template-columns: repeat(2, minmax(0, 1fr))") &&
    traderStyles.includes("flex-wrap: wrap"),
  "Mobile trader controls must remain discoverable without horizontal-only action/filter rows."
);

assert(
  globalStyles.includes("grid-template-columns: repeat(3, minmax(0, 1fr))") &&
    globalStyles.includes("overflow: visible"),
  "Mobile primary navigation must expose all destinations without horizontal-only scrolling."
);

console.log(
  "Trader workspace tests passed: India-first simple language, market switcher, fail-closed chart contract, paper controls, controlled read model reuse and trader/admin boundaries verified."
);
