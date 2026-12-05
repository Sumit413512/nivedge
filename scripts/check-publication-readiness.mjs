import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(path, "utf8");
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

const readiness = JSON.parse(read("config/publication-readiness.json"));
const layout = read("src/app/layout.tsx");
const robots = read("src/app/robots.ts");
const publisher = read("src/lib/config/publisher.ts");
const wrangler = read("wrangler.jsonc");
const preview = read(".github/workflows/cloudflare-preview.yml");
const development = read(".github/workflows/cloudflare-development.yml");

if (readiness.schema !== "nivedge-publication-readiness/v1") {
  fail("Publication-readiness schema changed unexpectedly.");
}

for (const key of [
  "public_indexing_approved",
  "production_hosting_approved",
  "legal_publication_approved",
  "production_auth_persistence_approved",
  "custom_domain_dns_approved",
]) {
  if (typeof readiness[key] !== "boolean") {
    fail(`Publication readiness must define boolean ${key}.`);
  }
}

if (!Array.isArray(readiness.open_gates) || !["#6", "#7", "#8", "#16"].every((gate) => readiness.open_gates.includes(gate))) {
  fail("Pre-launch publication readiness must retain the currently open critical gates.");
}

const prelaunch =
  !readiness.public_indexing_approved ||
  !readiness.production_hosting_approved ||
  !readiness.legal_publication_approved ||
  !readiness.production_auth_persistence_approved ||
  !readiness.custom_domain_dns_approved;

if (prelaunch) {
  if (!layout.includes("robots: { index: false, follow: false }")) {
    fail("Pre-launch root metadata must remain noindex/nofollow.");
  }

  if (!robots.includes('disallow: "/"')) {
    fail("Pre-launch robots policy must retain a site-wide disallow fallback.");
  }

  if (!publisher.includes("if (!host") || !publisher.includes("if (requestHost !== host) return null")) {
    fail("Publisher indexing must remain exact-host gated.");
  }

  for (const [name, source] of [
    ["wrangler.jsonc", wrangler],
    ["Cloudflare Preview workflow", preview],
    ["Cloudflare Development workflow", development],
  ]) {
    if (source.includes("NIVEDGE_PUBLISHER_HOST") || source.includes("NIVEDGE_ADSENSE_PUBLISHER_ID")) {
      fail(`${name} must not activate publisher/indexing configuration while publication readiness is incomplete.`);
    }
  }
}

if (readiness.public_indexing_approved) {
  for (const key of [
    "production_hosting_approved",
    "legal_publication_approved",
    "production_auth_persistence_approved",
    "custom_domain_dns_approved",
  ]) {
    if (!readiness[key]) {
      fail(`public_indexing_approved cannot be true while ${key} is false.`);
    }
  }
  if (readiness.open_gates.length !== 0) {
    fail("Public indexing approval requires the critical open-gate list to be empty.");
  }
}

console.log(
  prelaunch
    ? "Publication gate passed: indexing, publisher activation and custom-domain launch remain fail-closed."
    : "Publication gate passed: explicit production/publication approvals are internally consistent."
);
