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
const vercel = JSON.parse(read("vercel.json"));
const vercelPrelaunch = JSON.parse(read("config/vercel-prelaunch-control.json"));

if (readiness.schema !== "nivedge-publication-readiness/v1") {
  fail("Publication-readiness schema changed unexpectedly.");
}

for (const key of [
  "public_indexing_approved",
  "production_hosting_approved",
  "legal_publication_approved",
  "production_auth_persistence_approved",
  "custom_domain_dns_approved",
  "custom_domain_acquired",
  "custom_domain_dns_configured",
  "custom_domain_access_protected",
]) {
  if (typeof readiness[key] !== "boolean") {
    fail(`Publication readiness must define boolean ${key}.`);
  }
}

if (readiness.custom_domain !== "nivedge.net") {
  fail("Publication readiness must retain the acquired canonical domain identity.");
}

if (readiness.production_hosting_candidate !== "vercel") {
  fail("Publication readiness must record Vercel as the current protected production-hosting candidate.");
}

if (
  vercelPrelaunch.schema !== "nivedge-vercel-prelaunch-control/v1" ||
  vercelPrelaunch.canonical_domain !== readiness.custom_domain ||
  vercelPrelaunch.production_accepted !== false
) {
  fail("Vercel pre-launch control record must match the protected publication-readiness state.");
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
  if (readiness.custom_domain_acquired && readiness.custom_domain_dns_configured && !readiness.custom_domain_dns_approved) {
    if (!readiness.custom_domain_access_protected) {
      fail("A configured pre-launch custom domain must remain access-protected until DNS/publication approval.");
    }
  }

  if (vercel.git?.deploymentEnabled !== false || vercel.github?.enabled !== false) {
    fail("Pre-launch Vercel Git deployment must remain disabled in source by both current and compatibility guards.");
  }

  const expectedRemote = vercelPrelaunch.expected_remote_controls;
  if (
    expectedRemote?.sso_protection_scope !== "all" ||
    expectedRemote?.preview_deployments_disabled !== true ||
    expectedRemote?.auto_assign_custom_domains !== false
  ) {
    fail("Pre-launch Vercel remote-control expectations must remain fail-closed.");
  }

  const promotionPolicy = vercelPrelaunch.promotion_policy;
  if (
    promotionPolicy?.reviewed_deployment_git_sha_required !== true ||
    promotionPolicy?.candidate_ready_state !== "READY" ||
    promotionPolicy?.candidate_sha_rule !== "exact_main_or_docs_only_ancestor" ||
    !Array.isArray(promotionPolicy?.docs_only_paths) ||
    !promotionPolicy.docs_only_paths.includes("PROJECT_STATUS.md") ||
    !promotionPolicy.docs_only_paths.includes("docs/**") ||
    promotionPolicy?.require_sso_protection_scope !== "all" ||
    promotionPolicy?.require_auto_assign_custom_domains !== false
  ) {
    fail("Pre-launch Vercel promotion policy must reject stale runtime candidates and preserve protected remote controls.");
  }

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
