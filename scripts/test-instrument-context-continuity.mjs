import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const assert = (condition, message) => { if (!condition) throw new Error(message); };

const instrumentContext = read("src/modules/options/instrument-context.ts");
const contextBar = read("src/components/instrument-context-bar.tsx");
const contextStyles = read("src/components/instrument-context-bar.module.css");
const workflowNavigator = read("src/components/workflow-navigator.tsx");
const workflowStyles = read("src/components/workflow-navigator.module.css");
const marketsPage = read("src/app/markets/page.tsx");
const markets = read("src/app/markets/market-discovery.tsx");
const optionsPage = read("src/app/options/page.tsx");
const options = read("src/app/options/options-workspace.tsx");
const trader = read("src/app/trader/trader-workspace.tsx");
const research = read("src/app/research/page.tsx");
const opportunities = read("src/app/opportunities/page.tsx");
const opportunityDetail = read("src/app/opportunities/[versionId]/page.tsx");
const stress = read("src/app/opportunities/[versionId]/stress/page.tsx");
const experts = read("src/app/experts/page.tsx");
const expertDetail = read("src/app/experts/[slug]/page.tsx");
const verification = read("src/app/verification/page.tsx");
const methodology = read("src/app/methodology/page.tsx");
const paperTrades = read("src/app/paper-trades/page.tsx");
const sessionDrafts = read("src/app/paper-trades/session-drafts.tsx");
const manualPaperPlan = read("src/app/trader/manual-paper-plan.tsx");
const navigation = read("src/modules/marketplace/research-navigation.ts");

for (const label of ["Selected instrument", "Markets", "Options", "Research", "Trader", "Paper Trades", "Discover", "Inspect", "Verify", "Plan", "Review", "Paper first", "no order sent"]) {
  assert(contextBar.includes(label), `Instrument context rail is missing ${label}.`);
}
assert(contextBar.includes("targetPath") && contextBar.includes("instrumentHref(") &&
  contextBar.includes("symbol") && contextBar.includes("expiry") &&
  contextBar.includes("strike") && contextBar.includes("optionSide"),
  "Every tool link must retain the exact supported contract context while allowing reviewed route overrides.");
assert(contextBar.includes('aria-current={current === tool ? "step"') && contextBar.includes('aria-label={`${symbol} workflow`}'),
  "Context rail must identify the current workflow step and expose named navigation.");
assert(
  contextBar.indexOf('["markets", "01"') < contextBar.indexOf('["options", "02"') &&
    contextBar.indexOf('["options", "02"') < contextBar.indexOf('["research", "03"') &&
    contextBar.indexOf('["research", "03"') < contextBar.indexOf('["trader", "04"') &&
    contextBar.indexOf('["trader", "04"') < contextBar.indexOf('["paper-trades", "05"'),
  "Instrument workflow must follow Markets -> Options -> Research -> Trader -> Paper Trades."
);
for (const required of ["Core workflow", "Step {currentIndex + 1}", "Discover", "Inspect", "Verify", "Plan", "Review", 'aria-current={current === step ? "step"']) {
  assert(workflowNavigator.includes(required), `Generic workflow navigator is missing ${required}.`);
}
assert(research.includes('<WorkflowNavigator current="research" />') &&
  trader.includes('<WorkflowNavigator current="trader" />') &&
  paperTrades.includes('<WorkflowNavigator current="paper-trades" />'),
  "Direct-entry Research, Trader and Paper Trades must expose the core workflow when no instrument context exists.");

for (const source of [markets, options, trader, research, opportunities, opportunityDetail, stress, experts, expertDetail, verification, methodology, paperTrades]) {
  assert(source.includes("InstrumentContextBar"), "Every instrument-aware workflow surface must share the context rail.");
}
assert(instrumentContext.includes("readInstrumentContext") && instrumentContext.includes("readUnderlying(params.symbol)") &&
  instrumentContext.includes("readExpiry(params.expiry)") && instrumentContext.includes("readOptionSide(params.option)") &&
  instrumentContext.includes("strikeValue > 0") && instrumentContext.includes("Number.isFinite(strikeValue)"),
  "Shared query parsing must validate symbol, expiry, strike and option side in one fail-closed boundary.");
for (const source of [research, opportunities, opportunityDetail, stress, experts, expertDetail, verification, methodology, paperTrades]) {
  assert(source.includes("readInstrumentContext"), "Research and its subtools must parse instrument state through the validated helper.");
}
for (const source of [marketsPage, optionsPage]) {
  assert(source.includes("readUnderlying") && source.includes("readExpiry") && source.includes("readOptionSide"),
    "Markets and Options direct-entry pages must validate symbol, expiry and option side from shared links.");
  assert(source.includes("strikeValue") && source.includes("strikeValue > 0"),
    "Markets and Options direct-entry pages must validate strike before carrying it forward.");
}
assert(markets.includes('instrumentHref("/research", symbol, expiry') && markets.includes("Review Research"),
  "Markets must provide an instrument-aware Research handoff.");
assert(options.includes("requestedStrike") && options.includes("requestedOptionSide") && options.includes("paperHref"),
  "Options must retain a shared-link contract when returning to the planner.");
assert(research.includes("allIdeas.filter") && research.includes("Showing eligible published records for") && research.includes("No eligible published record currently matches"),
  "Research must scope eligible records and preserve an honest instrument-specific empty state.");
assert(research.includes("contextHref(`/opportunities/") && research.includes("contextHref(`/experts/") &&
  research.includes('contextHref("/methodology")') && research.includes('contextHref("/verification")'),
  "Research cards and trust links must retain instrument context into detail surfaces.");
assert(opportunities.includes("published.filter") && opportunities.includes("No eligible trade ideas currently match") && opportunities.includes("contextHref(`/opportunities/"),
  "Trade Ideas must scope by selected instrument and retain context into saved-version detail.");
assert(opportunityDetail.includes("requested.symbol === symbol") && opportunityDetail.includes("researchPaperPlanHref(opportunity, { symbol, expiry, strike, optionSide })") &&
  opportunityDetail.includes("contextHref(`/opportunities/") && opportunityDetail.includes('contextHref("/methodology")'),
  "Trade Idea detail must retain only a matching contract through stress, methodology and paper planning.");
assert(stress.includes("requested.symbol === symbol") && stress.includes("contextHref(`/opportunities/") && stress.includes('contextHref("/methodology")'),
  "What-if testing must preserve a matching contract when returning to research.");
assert(experts.includes("contextHref(`/experts/") && expertDetail.includes('contextHref("/research")') &&
  expertDetail.includes('contextHref("/verification")') && expertDetail.includes('contextHref("/methodology")'),
  "Expert discovery and detail must preserve active research context without inventing expert-instrument relationships.");
assert(manualPaperPlan.includes('instrumentHref("/paper-trades", symbol, expiry, "", strike, optionSide)'),
  "Paper planner must carry the exact selected contract into Paper Trades.");
assert(paperTrades.includes('current="paper-trades"') && paperTrades.includes("readInstrumentContext") && paperTrades.includes("<SessionDrafts"),
  "Paper Trades must join the shared instrument workflow and pass only validated context to session drafts.");
assert(sessionDrafts.includes("visibleDrafts") && sessionDrafts.includes("readUnderlying(draft.symbol) !== symbol") && sessionDrafts.includes("draft.optionSide !== optionSide"),
  "Paper Trades session drafts must scope by validated instrument context without changing account-history truth.");
assert(trader.includes('optionsPath = "/options"') &&
  trader.includes('instrumentHref(optionsPath, symbol, expiry, "", strike, optionSide)') &&
  trader.includes('instrumentHref("/verification", symbol, expiry, "", strike, optionSide)') &&
  trader.includes('instrumentHref("/methodology", symbol, expiry, "", strike, optionSide)') &&
  trader.includes('instrumentHref("/opportunities", symbol, expiry, "", strike, optionSide)'),
  "Trader navigation must not drop selected option contract context.");
for (const hidden of ['name="symbol"', 'name="expiry"', 'name="strike"', 'name="option"']) {
  assert(research.includes(hidden), `Research comparison must preserve ${hidden} through form submission.`);
}
assert(navigation.includes("ResearchInstrumentContext") && navigation.includes('query.set("expiry"') && navigation.includes('query.set("strike"') && navigation.includes('query.set("option"'),
  "Eligible research-to-plan handoff must preserve supported contract context.");
assert(contextStyles.includes("@media (max-width: 560px)") && contextStyles.includes("nth-child(5)") && contextStyles.includes(":focus-visible") && contextStyles.includes("prefers-reduced-motion"),
  "Shared context rail must be mobile-safe, keyboard-visible and reduced-motion aware.");
assert(workflowStyles.includes("@media (max-width: 620px)") && workflowStyles.includes("overflow-x: auto") &&
  workflowStyles.includes(":focus-visible") && workflowStyles.includes("prefers-reduced-motion"),
  "Generic workflow navigator must remain mobile-safe, keyboard-visible and reduced-motion aware.");

const combined = [contextBar, markets, options, trader, research, opportunities, opportunityDetail, stress, experts, expertDetail, verification, methodology, paperTrades, sessionDrafts, manualPaperPlan, navigation].join("\n");
for (const forbidden of ["submitOrder(", "createClient(", "supabase.", "guaranteed return", "sure-shot"]) {
  assert(!combined.toLowerCase().includes(forbidden.toLowerCase()), `Context continuity must not activate unsupported behavior: ${forbidden}`);
}

console.log("Instrument context continuity tests passed: validated query parsing, Markets/Options/Trader/Research/Paper Trades navigation, Research subtool/detail continuity, exact contract paper handoff, scoped session drafts, authoritative account-history separation and safe non-execution boundaries verified.");
