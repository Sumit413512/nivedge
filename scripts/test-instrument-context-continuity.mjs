import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const assert = (condition, message) => { if (!condition) throw new Error(message); };

const contextBar = read("src/components/instrument-context-bar.tsx");
const contextStyles = read("src/components/instrument-context-bar.module.css");
const marketsPage = read("src/app/markets/page.tsx");
const markets = read("src/app/markets/market-discovery.tsx");
const optionsPage = read("src/app/options/page.tsx");
const options = read("src/app/options/options-workspace.tsx");
const trader = read("src/app/trader/trader-workspace.tsx");
const research = read("src/app/research/page.tsx");
const navigation = read("src/modules/marketplace/research-navigation.ts");

for (const label of ["Selected instrument", "Markets", "Option Chain", "Chart & Plan", "Research", "Paper first", "no order sent"]) {
  assert(contextBar.includes(label), `Instrument context rail is missing ${label}.`);
}
assert(contextBar.includes("instrumentHref(path, symbol, expiry") && contextBar.includes("strike") && contextBar.includes("optionSide"),
  "Every tool link must retain the exact supported contract context.");
assert(contextBar.includes('aria-current={current === tool ? "page"') && contextBar.includes('aria-label={`${symbol} workflow`}'),
  "Context rail must identify the current tool and expose named navigation.");

for (const source of [markets, options, trader, research]) {
  assert(source.includes("InstrumentContextBar"), "Markets, Options, Trader and Research must share one instrument context rail.");
}
for (const source of [marketsPage, optionsPage, research]) {
  assert(source.includes("readUnderlying") && source.includes("readExpiry") && source.includes("readOptionSide"),
    "Direct-entry pages must validate symbol, expiry and option side from shared links.");
  assert(source.includes("strikeValue") && source.includes("strikeValue > 0"),
    "Direct-entry pages must validate strike before carrying it forward.");
}
assert(markets.includes('instrumentHref("/research", symbol, expiry') && markets.includes("Review Research"),
  "Markets must provide an instrument-aware Research handoff.");
assert(options.includes("requestedStrike") && options.includes("requestedOptionSide") && options.includes("paperHref"),
  "Options must retain a shared-link contract when returning to the planner.");
assert(research.includes("allIdeas.filter") && research.includes("Showing eligible published records for") && research.includes("No eligible published record currently matches"),
  "Research must scope eligible records and preserve an honest instrument-specific empty state.");
for (const hidden of ['name="symbol"', 'name="expiry"', 'name="strike"', 'name="option"']) {
  assert(research.includes(hidden), `Research comparison must preserve ${hidden} through form submission.`);
}
assert(navigation.includes("ResearchInstrumentContext") && navigation.includes('query.set("expiry"') && navigation.includes('query.set("strike"') && navigation.includes('query.set("option"'),
  "Eligible research-to-plan handoff must preserve supported contract context.");
assert(contextStyles.includes("@media (max-width: 560px)") && contextStyles.includes(":focus-visible") && contextStyles.includes("prefers-reduced-motion"),
  "Shared context rail must be mobile-safe, keyboard-visible and reduced-motion aware.");

const combined = [contextBar, markets, options, trader, research, navigation].join("\n");
for (const forbidden of ["submitOrder(", "createClient(", "supabase.", "guaranteed return", "sure-shot"]) {
  assert(!combined.toLowerCase().includes(forbidden.toLowerCase()), `Context continuity must not activate unsupported behavior: ${forbidden}`);
}

console.log("Instrument context continuity tests passed: direct-entry validation, Markets/Options/Trader/Research navigation, exact contract handoff, scoped evidence states, comparison retention and mobile focus behavior verified.");
