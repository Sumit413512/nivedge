import "./test-equity-stress.mjs";
import "./test-broker-authorization-security.mjs";
import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const home = readFileSync("src/app/page.tsx", "utf8");
const header = readFileSync("src/components/site-header.tsx", "utf8");
const commandLauncher = readFileSync("src/components/global-command.tsx", "utf8");
const commandDialog = readFileSync("src/components/global-command-dialog.tsx", "utf8");
const command = `${commandLauncher}\n${commandDialog}`;
const optionsPage = readFileSync("src/app/options/page.tsx", "utf8");
const optionsWorkspace = readFileSync("src/app/options/options-workspace.tsx", "utf8");
const optionsReadModel = readFileSync("src/modules/options/option-chain-read-model.ts", "utf8");
const optionsMarketData = readFileSync("src/domain/options-market-data.ts", "utf8");
const options = `${optionsPage}\n${optionsWorkspace}\n${optionsReadModel}\n${optionsMarketData}`;
const brokers = readFileSync("src/app/brokers/page.tsx", "utf8");
const watchlistPage = readFileSync("src/app/watchlist/page.tsx", "utf8");
const strategiesPage = readFileSync("src/app/strategies/page.tsx", "utf8");
const learnPage = readFileSync("src/app/learn/page.tsx", "utf8");
const workspaceToolNav = readFileSync("src/components/workspace-tool-nav.tsx", "utf8");
const workspaceToolStyles = readFileSync("src/components/workspace-tool-nav.module.css", "utf8");
const brokerReadiness = readFileSync("src/modules/brokers/public-provider-readiness.ts", "utf8");
const security = readFileSync("src/app/security/page.tsx", "utf8");
const layout = readFileSync("src/app/layout.tsx", "utf8");
const footer = readFileSync("src/components/site-footer.tsx", "utf8");
const publicBoundary = readFileSync("src/modules/market-data/public-market-boundary.ts", "utf8");
const globals = readFileSync("src/app/globals.css", "utf8");
const homeStyles = readFileSync("src/app/home.module.css", "utf8");
const accountStyles = readFileSync("src/app/(customer-auth)/account.module.css", "utf8");
const roadmap = readFileSync(
  "docs/04-architecture/24_NIVEDGE_PRODUCT_REBUILD_ROADMAP_V1.md",
  "utf8"
);

assert(
  home.includes("Built for Indian traders · global public data expanding") &&
    home.includes("Discover the market.") &&
    home.includes("Plan the trade.") &&
    home.includes("Start with Markets") &&
    home.includes("PaperPlanPreview") &&
    home.includes("Provider-gated") &&
    home.includes("keeping unavailable or provider-gated data visibly separate") &&
    home.includes("United States") &&
    home.includes("Data-gated"),
  "Homepage must express global ambition while preserving honest active-market boundaries."
);

assert(
  header.includes('src="/nivedge-logo.jpg"') &&
    footer.includes('src="/nivedge-logo.jpg"') &&
    layout.includes('icon: "/nivedge-mark.jpg"') &&
    !header.includes("/nivedge-mark.png") &&
    !footer.includes("/nivedge-mark.png"),
  "Product shell must use the approved uploaded NIVEDGE wordmark and matching compact site icon."
);

assert(
  globals.includes("--ink: #2a0149;") &&
    globals.includes("--accent: #5e0195;") &&
    globals.includes("--signal: #7401b4;") &&
    globals.includes("--focus: #920ad6;") &&
    layout.includes('themeColor: "#5e0195"') &&
    homeStyles.includes("#7401b4") &&
    homeStyles.includes("#920ad6") &&
    accountStyles.includes("#5e0195") &&
    !homeStyles.includes("#74324f") &&
    !accountStyles.includes("#431829"),
  "Product surfaces must stay aligned to the current NIVEDGE violet logo palette instead of the retired maroon theme."
);

assert(
  command.includes('event.key === "/"') &&
    command.includes('event.key === "Escape"') &&
    command.includes('role="dialog"') &&
    command.includes('aria-modal="true"') &&
    command.includes("autoFocus") &&
    command.includes('triggerRef.current?.focus()'),
  "Global command must support keyboard opening, dismissal, dialog semantics and focus restoration."
);

for (const [label, href] of [
  ["Markets", "/markets"],
  ["Options", "/options"],
  ["Research", "/research"],
  ["Trader", "/trader"],
  ["Paper Trades", "/paper-trades"],
]) {
  assert(
    header.includes(`["${label}", "${href}"]`),
    `Primary navigation is missing ${label} -> ${href}`
  );
}

assert(
  options.includes("Option Chain prices are unavailable.") &&
    options.includes("does not show fake sample prices") &&
    options.includes("NIFTY") &&
    options.includes("BANKNIFTY") &&
    options.includes("Delta") &&
    options.includes("OI"),
  "Options entry must be India-first and must fail closed without live market data."
);

assert(
  workspaceToolNav.includes("Workspace tools") &&
    workspaceToolNav.includes("Support the core workflow") &&
    workspaceToolNav.includes('href="/sign-in?next=%2Fdashboard"') &&
    workspaceToolNav.includes('href="/markets"') &&
    workspaceToolNav.includes('["watchlist", "Watchlist", "Monitor", "/watchlist"]') &&
    workspaceToolNav.includes('["strategies", "Strategy Lab", "Model", "/strategies"]') &&
    workspaceToolNav.includes('["brokers", "Brokers", "Connect", "/brokers"]') &&
    workspaceToolNav.includes('["learn", "Learn", "Understand", "/learn"]') &&
    workspaceToolNav.includes('aria-current={current === tool ? "page"'),
  "Supporting tools must share Dashboard/core-workflow exits and current-page semantics."
);

assert(
  watchlistPage.includes('<WorkspaceToolNav current="watchlist" />') &&
    strategiesPage.includes('<WorkspaceToolNav current="strategies" />') &&
    brokers.includes('<WorkspaceToolNav current="brokers" />') &&
    learnPage.includes('<WorkspaceToolNav current="learn" />'),
  "Watchlist, Strategy Lab, Brokers and Learn must stay connected through the shared workspace-tool navigator."
);

assert(
  workspaceToolStyles.includes("@media (max-width: 560px)") &&
    workspaceToolStyles.includes("overflow-x: auto") &&
    workspaceToolStyles.includes(":focus-visible") &&
    workspaceToolStyles.includes("prefers-reduced-motion"),
  "Supporting-tool navigation must remain responsive, keyboard-visible and reduced-motion aware."
);

assert(
  brokers.includes("publicBrokerReadiness") &&
    brokers.includes("Provider login") &&
    brokers.includes("Server token exchange") &&
    brokers.includes("Live order submission") &&
    brokerReadiness.includes("Zerodha Kite Connect") &&
    brokerReadiness.includes("Upstox") &&
    brokerReadiness.includes("Kraken Spot") &&
    brokerReadiness.includes("Public market data active") &&
    brokerReadiness.includes("Kraken Futures") &&
    brokerReadiness.includes("Public derivatives data active") &&
    brokerReadiness.includes("DhanHQ Partner"),
  "Broker entry must map current official provider authorization paths while keeping connection separate from live execution."
);

assert(
  security.includes("publicMarketBoundary.marketData.status") &&
    security.includes("publicMarketBoundary.brokerAccess.status") &&
    security.includes("publicMarketBoundary.execution.status") &&
    security.includes("publicMarketBoundary.operatingSummary") &&
    security.includes("Paper outcomes are not live broker records") &&
    security.includes("NIVEDGE does not ask you to type your broker password") &&
    security.includes('href="/markets/overview"') &&
    security.includes('href="/research"') &&
    security.includes('href="/paper-trades"') &&
    publicBoundary.includes("Kraken public crypto spot and perpetual derivatives context") &&
    publicBoundary.includes("daily ECB currency references") &&
    layout.includes("publicMarketBoundary.metadataDescription") &&
    footer.includes("publicMarketBoundary.footerSummary") &&
    publicBoundary.includes("licensed public Indian derivatives feed is not active") &&
    publicBoundary.includes("Live broker order submission is disabled") &&
    !security.includes("Live feed not enabled") &&
    !security.includes("Live production market feeds, broker connections and real"),
  "Trust page must consume the shared current capability boundary without retaining stale all-feeds-disabled claims."
);

for (const forbidden of [
  "guaranteed call",
  "sure-shot",
  "sure shot",
  "100% accurate",
  "instant profit"
]) {
  assert(
    !home.toLowerCase().includes(forbidden) &&
      !options.toLowerCase().includes(forbidden) &&
      !brokers.toLowerCase().includes(forbidden) &&
      !security.toLowerCase().includes(forbidden),
    `Product shell contains prohibited hype language: ${forbidden}`
  );
}

for (const forbidden of [
  "submitOrder(",
  "fetch(",
  "createClient(",
  "supabase.",
  "service_role"
]) {
  assert(
    !options.includes(forbidden) && !brokers.includes(forbidden),
    `Product shell must not activate broker/database behavior from presentation pages: ${forbidden}`
  );
}

assert(
  roadmap.includes("Stage 3 — Indian Options workspace") &&
    roadmap.includes("Stage 5 — Broker connections") &&
    roadmap.includes("Stage 9 — Crypto workspace") &&
    roadmap.includes("Stage 10 — Forex workspace") &&
    roadmap.includes("Permanent engineering boundaries"),
  "Rebuild roadmap must cover the requested staged frontend/backend/product delivery."
);

console.log(
  "Product shell tests passed: global-ready language, familiar trading navigation, keyboard command access, safe broker entry and staged coverage verified."
);

// Independently gated reviewed-publication comparison regressions.
await import("./test-development-comparison.mjs");

await import("./test-development-evidence.mjs");

await import("./test-kite-evidence-normalization.mjs");

await import("./test-kite-private-read-evidence.mjs");

await import("./test-private-broker-state-store.mjs");

await import("./test-closed-paper-outcomes.mjs");

await import("./test-private-kite-capture-store.mjs");

await import("./test-private-read-credential-store.mjs");

await import("./test-private-kite-capture-orchestrator.mjs");

await import("./test-fixture-execution-rehearsal.mjs");

await import("./test-scoped-broker-runtime-database.mjs");

await import("./test-dedicated-broker-transaction-executor.mjs");

await import("./test-private-json.mjs");

await import("./test-research-read.mjs");

await import("./test-thesis-review.mjs");

await import("./test-thesis-replay.mjs");

await import("./test-research-records.mjs");

await import("./test-research-audit.mjs");

await import("./test-research-write.mjs");
