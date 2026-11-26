import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(path, "utf8");
}

function assert(condition, message) {
  if (!condition) {
    console.error(message);
    process.exit(1);
  }
}

const config = JSON.parse(read("wrangler.jsonc"));
const pkg = JSON.parse(read("package.json"));
const nextConfig = read("next.config.ts");
const workflow = read(".github/workflows/cloudflare-preview.yml");
const openNextConfig = read("open-next.config.ts");
const gitignore = read(".gitignore");

assert(config.name === "nivedge", "Cloudflare Worker name must remain nivedge.");
assert(config.main === "cloudflare-worker.mjs", "Cloudflare Worker entry must enforce the final response policy.");
const worker = read("cloudflare-worker.mjs");
assert(worker.includes('from "./.open-next/worker.js"') && worker.includes("secureWorkerResponse(request, await handler.fetch(request,env,ctx))"), "Worker must delegate to OpenNext and enforce response security.");
assert(config.compatibility_date === "2026-09-28", "Cloudflare compatibility date must remain explicit and reviewed.");
assert(Array.isArray(config.compatibility_flags) && config.compatibility_flags.includes("nodejs_compat"), "Cloudflare deployment must retain nodejs_compat.");
assert(config.workers_dev === false, "Wrangler config must not implicitly manage the stable workers.dev route; workflows own development and preview routing.");
assert(config.preview_urls === true, "Cloudflare Preview URLs must remain explicitly enabled.");
assert(config.assets?.directory === ".open-next/assets", "Cloudflare assets directory must remain .open-next/assets.");
assert(config.assets?.binding === "ASSETS", "Cloudflare assets binding must remain ASSETS.");
assert(JSON.stringify(config.assets?.run_worker_first) === JSON.stringify(["/*","!/_next/static/*"]), "All application paths must reach the Worker security policy; only immutable Next assets may bypass.");
assert(config.assets?.html_handling === "none" && config.assets?.not_found_handling === "none", "Worker-first routing requires exact static paths and no asset fallback.");
assert(JSON.stringify(config.ratelimits) === JSON.stringify([
  { name: "NIVEDGE_READ_BUDGET", namespace_id: "846210101", simple: { limit: 120, period: 60 } },
  { name: "NIVEDGE_WRITE_BUDGET", namespace_id: "846210102", simple: { limit: 60, period: 60 } }
]), "Edge budget binding configuration requires explicit review.");
assert(worker.includes("await checkEdgeRequestBudget(request, env)") && worker.indexOf("await checkEdgeRequestBudget") < worker.indexOf("await handler.fetch"), "Request budget must run before OpenNext.");
assert(workflow.includes("worker-request-budget.mjs"), "Preview artifact must include edge request budget module.");
assert(workflow.includes("node scripts/probe-preview-private-budget.mjs"), "Preview must exercise both protected request classes.");
assert(config.observability?.enabled === true, "Cloudflare Worker observability must remain enabled.");
assert(config.previews && typeof config.previews === "object", "Cloudflare previews configuration must remain explicit.");

assert(
  pkg.scripts["cloudflare:prepare"] ===
    "npm install --no-save --package-lock=false @opennextjs/cloudflare@1.20.17 wrangler@4.165.0",
  "Cloudflare tooling preparation must remain exact-pinned, security-reviewed and lockfile-neutral."
);
assert(
  pkg.scripts["cloudflare:build:prepared"] ===
    "next build --webpack && opennextjs-cloudflare build --skipNextBuild",
  "Prepared Cloudflare build must explicitly create a Next 16 Webpack output before OpenNext adaptation."
);
assert(
  pkg.scripts["cloudflare:build"] ===
    "npm run check:cloudflare-tooling-audit && npm run cloudflare:prepare && npm run cloudflare:build:prepared",
  "Cloudflare build must audit and prepare pinned tooling before the prepared worker build."
);
assert(
  pkg.scripts["cloudflare:preview"] ===
    "npm run cloudflare:build && wrangler preview",
  "Cloudflare Preview command must use the prepared pinned Wrangler."
);
assert(openNextConfig.includes("defineCloudflareConfig"), "OpenNext Cloudflare config must remain explicit.");
assert(/output:\s*["']standalone["']/.test(nextConfig), "Next.js must emit standalone server output for OpenNext adaptation.");

for (const required of [
  "github.event.pull_request.head.repo.full_name == github.repository",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ACCOUNT_ID",
  "npm run cloudflare:prepare",
  "npm run check:cloudflare-tooling-audit",
  "user/tokens/verify",
  "accounts/$CLOUDFLARE_ACCOUNT_ID/tokens/verify",
  "Ensure undeployed Cloudflare Worker identity exists",
  "Ensure workers.dev preview hosting preserves stable route",
  "/workers/subdomain",
  "nivedge-sumit413512",
  "\"enabled\":true",
  "\"previews_enabled\":true",
  "/workers/scripts/nivedge/subdomain",
  "/workers/workers?per_page=100",
  "\"name\":\"nivedge\"",
  "npm run cloudflare:build:prepared",
  "cloudflare-worker.mjs",
  "worker-response-security.mjs",
  "npx --no-install wrangler preview",
  "wrangler-preview-output.txt",
  "Cloudflare created the Preview but returned no immutable deployment URL.",
  "parsed.deployment?.urls?.[0]",
  "preview_alias_url",
  "/healthz",
  "pull-requests: write",
  "cancel-in-progress: true"
]) {
  assert(workflow.includes(required), `Cloudflare Preview workflow missing: ${required}`);
}

assert(!workflow.includes('"enabled":false'), "Cloudflare Preview workflow must never disable the stable workers.dev route.");
assert(!workflow.includes("/workers/workers/nivedge"), "Cloudflare Preview workflow must use the canonical Worker script subdomain API instead of mutating beta Worker subdomain state.");
assert(!workflow.includes("client_secret"), "Cloudflare workflow must never contain application client secrets.");
assert(!workflow.includes("access_token:"), "Cloudflare workflow must never commit access tokens.");
assert(gitignore.includes(".open-next/"), "OpenNext build output must stay ignored.");
assert(gitignore.includes(".wrangler/"), "Wrangler local state must stay ignored.");

console.log("Cloudflare deployment checks passed: pinned OpenNext/Wrangler build, immutable preview URL verification, stable workers.dev route preservation, same-repo secret boundary and health probe are intact.");

const credentialCheckIndex = workflow.indexOf("id: cloudflare_auth");
const toolingAuditIndex = workflow.indexOf("npm run check:cloudflare-tooling-audit");
const toolingPrepareIndex = workflow.indexOf("npm run cloudflare:prepare");
assert(
  toolingAuditIndex >= 0 && toolingPrepareIndex > toolingAuditIndex,
  "Cloudflare preview must audit tooling before preparation."
);
const authValidationIndex = workflow.indexOf("Validate Cloudflare API token");
const workerBuildIndex = workflow.indexOf("Build Cloudflare Worker bundle");
assert(
  credentialCheckIndex >= 0 &&
    authValidationIndex > credentialCheckIndex &&
    workerBuildIndex > authValidationIndex,
  "Cloudflare credentials must be checked and authenticated before the Worker build."
);

const workerBootstrapIndex = workflow.indexOf("Ensure undeployed Cloudflare Worker identity exists");
assert(
  workerBootstrapIndex > authValidationIndex &&
    workerBuildIndex > workerBootstrapIndex,
  "Cloudflare Worker identity bootstrap must run after token validation and before the Worker build."
);

const previewHostIndex = workflow.indexOf("Ensure workers.dev preview hosting preserves stable route");
assert(
  previewHostIndex > workerBootstrapIndex &&
    workerBuildIndex > previewHostIndex,
  "Route-preserving workers.dev preview setup must run after Worker bootstrap and before the Worker build."
);

assert(
  workflow.includes("wrangler preview delete"),
  "Cloudflare preview cleanup command must remain present."
);
assert(
  workflow.includes('--worker-name "nivedge"'),
  "Cloudflare preview cleanup must target the nivedge Worker."
);
assert(
  workflow.includes("--skip-confirmation"),
  "Cloudflare preview cleanup must use Wrangler's supported non-interactive skip-confirmation flag."
);
assert(
  !workflow.includes("--force"),
  "Cloudflare preview cleanup must not use the unsupported Wrangler --force flag."
);
