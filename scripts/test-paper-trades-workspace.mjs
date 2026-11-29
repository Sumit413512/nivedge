import { readFileSync } from "node:fs";

function read(path) { return readFileSync(path, "utf8"); }
function assert(condition, message) { if (!condition) throw new Error(message); }

const page = read("src/app/paper-trades/page.tsx");
const pageStyles = read("src/app/paper-trades/paper-trades-page.module.css");
const drafts = read("src/app/paper-trades/session-drafts.tsx");
const draftStyles = read("src/app/paper-trades/session-drafts.module.css");
const states = read("src/components/paper-trading/paper-trade-route-state.tsx");
const detail = read("src/components/paper-trading/paper-trade-detail-view.tsx");

for (const copy of [
  "Plan the trade. Record the decision. Review the outcome.",
  "Paper trade lifecycle",
  "Paper Trades and journal",
  "Private account record"
]) assert(page.includes(copy), `Paper Trades control room is missing: ${copy}`);

for (const stage of ["Draft", "Waiting", "Simulated"]) {
  assert(page.includes(stage), `Paper lifecycle is missing ${stage}.`);
}
assert(page.includes("PAPER / SIMULATED — NO BROKER EXECUTION") || states.includes("PAPER / SIMULATED — NO BROKER EXECUTION"), "Paper-only boundary must remain visible.");
assert(page.includes("<SessionDrafts />") && page.includes("PaperTradePortfolioRouteState"), "Page must compose session drafts and account history without conflating them.");

for (const label of ["Draft plans", "Instruments", "Combined planned risk", "Browser tab"]) {
  assert(drafts.includes(label), `Session summary is missing ${label}.`);
}
assert(drafts.includes("instrumentHref(\"/trader\"") && drafts.includes("draft.expiry") && drafts.includes("draft.strike") && drafts.includes("draft.optionSide"), "Reopen must preserve the exact instrument contract context.");
assert(drafts.includes("exportManualDrafts") && drafts.includes("importManualDrafts") && drafts.includes("manualDraftBackupMaxBytes"), "Portable backups must retain existing validation and size limits.");
assert(drafts.includes("not fills, positions or account performance"), "Session storage must be distinguished from performance history.");

for (const link of ['href="/sign-in"', 'href="/register"', 'href="/markets"', 'href="/security"']) {
  assert(states.includes(link), `Blocked account states must provide a useful ${link} action.`);
}
assert(states.includes("Awaiting verified storage") && states.includes("Broker orders") && states.includes("Not enabled"), "Unavailable persistence must explain each capability honestly.");
assert(detail.includes("All Paper Trades") && detail.includes("Open {model.symbol} in Markets") && detail.includes("Review supporting research") && detail.includes("Build another paper plan"), "Detail must reconnect the record to Markets, Research and planning.");

for (const css of [pageStyles, draftStyles]) {
  assert(css.includes("@media (max-width:"), "Paper workspace must include a dedicated mobile layout.");
  assert(css.includes(":focus-visible") || draftStyles.includes(":focus-within"), "Paper workspace actions must have visible keyboard focus.");
}
assert(pageStyles.includes("prefers-reduced-motion"), "Paper workspace must respect reduced-motion preferences.");

const combined = [page, drafts, states, detail].join("\n");
for (const forbidden of ["live profit", "guaranteed", "risk-free", "sample P&L", "submitOrder(", "supabase."]) {
  assert(!combined.toLowerCase().includes(forbidden.toLowerCase()), `Paper workspace contains unsupported behavior or claim: ${forbidden}`);
}

console.log("Paper Trades workspace tests passed: lifecycle, session/account separation, contract-aware reopen, portable backups, honest storage states, connected detail navigation, focus and mobile behavior verified.");
