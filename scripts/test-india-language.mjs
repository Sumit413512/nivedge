import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const publicFiles = [
  "src/app/page.tsx",
  "src/components/site-header.tsx",
  "src/components/site-footer.tsx",
  "src/modules/market-data/public-market-boundary.ts",
  "src/app/trader/trader-workspace.tsx",
  "src/app/options/options-workspace.tsx",
  "src/app/paper-trades/page.tsx",
  "src/app/paper-trades/[requestId]/page.tsx",
  "src/app/paper-trades/loading.tsx",
  "src/app/paper-trades/error.tsx",
  "src/components/paper-trading/paper-trade-list-view.tsx",
  "src/components/paper-trading/paper-trade-detail-view.tsx",
  "src/components/paper-trading/paper-trade-route-state.tsx",
  "src/app/brokers/page.tsx",
  "src/app/experts/page.tsx",
  "src/app/experts/[slug]/page.tsx",
  "src/app/opportunities/page.tsx",
  "src/app/opportunities/[versionId]/page.tsx",
  "src/app/opportunities/[versionId]/stress/page.tsx",
  "src/app/verification/page.tsx",
  "src/app/methodology/page.tsx",
  "src/app/security/page.tsx",
  "src/app/error.tsx",
  "src/app/global-error.tsx",
  "src/app/not-found.tsx",
  "src/app/trader/error.tsx",
  "src/app/trader/loading.tsx",
  "src/components/evidence/evidence-tag.tsx",
  "src/components/evidence/metric-with-methodology.tsx",
  "src/components/evidence/risk-block.tsx",
  "src/components/evidence/broker-order-status.tsx",
  "src/components/trust/evidence-coverage.tsx",
  "src/components/trust/registration-identity.tsx",
  "src/components/trust/stress-scenario-table.tsx",
  "src/components/trust/compliance-status-panel.tsx",
  "src/components/workflows/opportunity-header.tsx",
  "src/components/workflows/broker-connection-card.tsx",
  "src/components/workflows/execution-intent-ticket.tsx",
  "src/components/workflows/consent-gate.tsx",
  "src/components/account/account-security-panel.tsx",
  "src/components/account/account-security-manager.tsx"
];

const sources = Object.fromEntries(
  publicFiles.map((path) => [path, readFileSync(path, "utf8")])
);
const combined = Object.values(sources).join("\n");
const normalizedPublicCopy = combined.replace(/\s+/g, " ").toLowerCase();

for (const phrase of [
  "Evidence before influence.",
  "Opportunity marketplace",
  "Opportunity contract",
  "Expert provenance",
  "Evidence passport",
  "Verification architecture",
  "Verification model",
  "Security architecture",
  "Regulatory identity",
  "Publication permission",
  "Execution boundary",
  "immutable version",
  "Stress Lab",
  "stop/invalidation",
  "Insufficient evidence",
  "controlled read model",
  "provenance context",
  "server-only token exchange",
  "capability-limited connection",
  "system of record",
  "Application error",
  "approved foundation",
  "identity assurance",
  "TOTP multi-factor authentication",
  "Revoke authenticated sessions",
  "controlled trader view",
  "current projection",
  "current trader projection",
  "signal-level fact",
  "persisted paper positions",
  "broker-originated data",
  "restricted server-side storage",
  "reusable broker tokens",
  "paper engine records a fill",
  "live-order permission"
]) {
  assert(
    !normalizedPublicCopy.includes(phrase.toLowerCase()),
    `Public UI reintroduced technical/jargon phrase: ${phrase}`
  );
}

for (const phrase of [
  "Plan the trade.",
  "Built for Indian traders",
  "Open Markets",
  "Indian Option Chain",
  "Find a trade. Check the risk. Plan it.",
  "Trade Ideas",
  "Paper Trades",
  "PAPER / SIMULATED — NO BROKER EXECUTION",
  "How We Check",
  "How It Works",
  "Account Safety",
  "Connect Broker",
  "Stop Loss",
  "What-if Test",
  "Registration details",
  "Record coverage",
  "Expert details"
]) {
  assert(
    combined.includes(phrase),
    `India-first public language is missing required phrase: ${phrase}`
  );
}

assert(
  sources["src/components/site-header.tsx"].includes('["Markets", "/markets"]') &&
    sources["src/components/site-header.tsx"].includes('["Paper Trades", "/paper-trades"]') &&
    sources["src/components/site-header.tsx"].includes('["Options", "/options"]') &&
    sources["src/components/site-header.tsx"].includes('["Research", "/research"]') &&
    sources["src/components/site-header.tsx"].includes('["Trader", "/trader"]'),
  "Primary navigation must keep familiar trading labels."
);

const footer = sources["src/components/site-footer.tsx"];
const publicBoundary = sources["src/modules/market-data/public-market-boundary.ts"];
assert(
  !footer.includes("Paper trading is available now.") &&
    footer.includes("publicMarketBoundary.footerSummary") &&
    publicBoundary.includes("You can plan paper trades now.") &&
    publicBoundary.includes("Saved Paper Trades history"),
  "Footer must consume the shared boundary that distinguishes current paper planning from unavailable durable Paper Trades history."
);

for (const phrase of [
  "guaranteed profit",
  "guaranteed return",
  "sure-shot",
  "sure shot",
  "risk-free trade",
  "100% accurate"
]) {
  assert(
    !combined.toLowerCase().includes(phrase),
    `Public UI contains unsupported trading claim: ${phrase}`
  );
}

console.log(
  "India-language checks passed: public NIVEDGE copy uses familiar trading terms, distinguishes paper planning from saved Paper Trade availability, covers mounted Paper Trades routes and preserves no-hype boundaries."
);
