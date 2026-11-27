import "./test-equity-stress.mjs";
import "./test-broker-authorization-security.mjs";
import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const home = readFileSync("src/app/page.tsx", "utf8");
const header = readFileSync("src/components/site-header.tsx", "utf8");
const optionsPage = readFileSync("src/app/options/page.tsx", "utf8");
const optionsWorkspace = readFileSync("src/app/options/options-workspace.tsx", "utf8");
const optionsReadModel = readFileSync("src/modules/options/option-chain-read-model.ts", "utf8");
const optionsMarketData = readFileSync("src/domain/options-market-data.ts", "utf8");
const options = `${optionsPage}\n${optionsWorkspace}\n${optionsReadModel}\n${optionsMarketData}`;
const brokers = readFileSync("src/app/brokers/page.tsx", "utf8");
const roadmap = readFileSync(
  "docs/04-architecture/24_NIVEDGE_PRODUCT_REBUILD_ROADMAP_V1.md",
  "utf8"
);

assert(
  home.includes("Built for Indian traders") &&
    home.includes("Open Option Chain") &&
    home.includes("Charts, Watchlist and Positions") &&
    home.includes("PaperPlanPreview") &&
    home.includes("Equity swing") &&
    home.includes("Crypto") &&
    home.includes("Forex"),
  "Homepage must clearly express the market priority and familiar trader workflow."
);

for (const [label, href] of [
  ["Trade", "/trader"],
  ["Options", "/options"],
  ["Brokers", "/brokers"],
  ["Experts", "/experts"],
  ["Learn", "/methodology"]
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
  brokers.includes("Zerodha") &&
    brokers.includes("Upstox") &&
    brokers.includes("Dhan") &&
    brokers.includes("Login with your broker") &&
    brokers.includes("Confirm live orders"),
  "Broker entry must use simple Indian-trader language while keeping connection separate from live execution."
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
      !brokers.toLowerCase().includes(forbidden),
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
  "Product shell tests passed: India-first language, familiar trading navigation, safe broker entry, no fabricated live data and staged rebuild roadmap verified."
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
