import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const nav = read("src/components/market/market-mode-nav.tsx");
const overview = read("src/app/markets/overview/page.tsx");
const india = read("src/app/markets/page.tsx");
const equities = read("src/app/markets/equities/page.tsx");
const crypto = read("src/app/markets/crypto/page.tsx");
const fx = read("src/app/markets/fx/page.tsx");
const home = read("src/app/page.tsx");
const publicBoundary = read("src/modules/market-data/public-market-boundary.ts");
const command = read("src/components/global-command-dialog.tsx");
const ci = read(".github/workflows/ci.yml");
const pkg = read("package.json");

for (const [label, href] of [
  ["Overview", "/markets/overview"],
  ["Indian markets", "/markets"],
  ["Equities", "/markets/equities"],
  ["Crypto", "/markets/crypto"],
  ["Forex", "/markets/fx"]
]) {
  assert(nav.includes(`label: "${label}"`) && nav.includes(`href: "${href}"`), `Shared market navigation is missing ${label}.`);
}
assert(nav.includes('aria-current={mode.id === current ? "page" : undefined}'), "Shared market navigation must expose the active surface.");

for (const [name, source, current] of [
  ["India", india, 'current="india"'],
  ["Equities", equities, 'current="equities"'],
  ["Crypto", crypto, 'current="crypto"'],
  ["FX", fx, 'current="fx"']
]) {
  assert(source.includes("MarketModeNav") && source.includes(current), `${name} market page must use the shared market navigation component.`);
  assert(!source.includes('aria-label="Market type"'), `${name} market page must not retain an inline duplicate Market type navigation block.`);
}

for (const required of [
  "readOptionsWorkspace()",
  "readKrakenCryptoMarket()",
  "readKrakenPerpetualMarket()",
  "readFxReferences()",
  "One desk for what is live, referenced, and still gated.",
  "Kraken Spot REST",
  "Kraken Futures REST",
  "Public derivatives context only; leverage and private trading disabled",
  "ECB via Frankfurter",
  "No public chain provider",
  "It does not create fallback prices"
]) {
  assert(overview.includes(required), `Market overview is missing required boundary or source: ${required}`);
}
for (const forbidden of ["submitOrder(", "placeOrder(", "service_role", "Math.random("]) {
  assert(!overview.includes(forbidden), `Market overview must not introduce execution or fabricated data behavior: ${forbidden}`);
}

assert(
  home.includes('href="/markets/overview"') &&
    home.includes("publicMarketBoundary.summary") &&
    publicBoundary.includes("Live crypto spot + public perpetual context + daily ECB FX references are active"),
  "Homepage must link to the unified overview and consume the shared current public-data boundary."
);
assert(command.includes('href: "/markets/overview"') && command.includes('href: "/markets/fx"'), "Global command must expose the new market overview and FX reference desk.");
assert(ci.includes("npm run test:fx-reference") && ci.includes("npm run test:market-overview"), "CI must execute the FX and market overview regressions explicitly.");
assert(pkg.includes('"test:market-overview": "node scripts/test-market-overview.mjs"') && pkg.includes("npm run test:market-overview"), "Market overview regression test must be part of npm verify.");

console.log("Market overview tests passed: shared navigation, live/reference/gated source separation, homepage status accuracy and no-execution boundaries verified.");
