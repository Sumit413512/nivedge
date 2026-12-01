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
assert(worker.includes('from "./market-stream-route.mjs"') && worker.includes('import { MarketStreamRoom } from "./market-stream-room.mjs"') && worker.includes("export { MarketStreamRoom };") && worker.includes("routeMarketStream(correlated.request, env)") && worker.includes('from "./.open-next/worker.js"') && worker.includes('from "./worker-correlation.mjs"') && worker.includes('from "./worker-request-budget.mjs"') && worker.includes('from "./worker-maintenance.mjs"') && worker.includes("correlateWorkerRequest(request)") && worker.includes("checkWorkerMaintenance(correlated.request, env)") && worker.includes("await checkEdgeRequestBudget(correlated.request, env)") && worker.includes("await handler.fetch(correlated.request, env, ctx)") && worker.includes("correlated.correlationId"), "Worker must establish server-owned correlation before maintenance and opt-in request-budget controls, then delegate the correlated request to OpenNext and enforce correlated response security.");
assert(config.compatibility_date === "2026-09-28", "Cloudflare compatibility date must remain explicit and reviewed.");
assert(Array.isArray(config.compatibility_flags) && config.compatibility_flags.includes("nodejs_compat"), "Cloudflare deployment must retain nodejs_compat.");
assert(config.workers_dev === false, "Wrangler config must not implicitly manage the stable workers.dev route; workflows own development and preview routing.");
assert(config.preview_urls === true, "Cloudflare Preview URLs must remain explicitly enabled.");
assert(config.assets?.directory === ".open-next/assets", "Cloudflare assets directory must remain .open-next/assets.");
assert(config.assets?.binding === "ASSETS", "Cloudflare assets binding must remain ASSETS.");
assert(JSON.stringify(config.assets?.run_worker_first) === JSON.stringify(["/*","!/_next/static/*"]), "All application paths must reach the Worker security policy; only immutable Next assets may bypass.");
assert(config.assets?.html_handling === "none" && config.assets?.not_found_handling === "none", "Worker-first routing requires exact static paths and no asset fallback.");
assert(config.observability?.enabled === true, "Cloudflare Worker observability must remain enabled.");
assert(JSON.stringify(config.durable_objects?.bindings) === JSON.stringify([{name:"MARKET_STREAM_ROOMS",class_name:"MarketStreamRoom"}]), "Public live market streaming must use the reviewed MarketStreamRoom Durable Object binding.");
assert(JSON.stringify(config.previews?.durable_objects?.bindings) === JSON.stringify([{name:"MARKET_STREAM_ROOMS",class_name:"MarketStreamRoom"}]), "Cloudflare Previews must explicitly bind MarketStreamRoom because the stream router reads the namespace from env.");
assert(JSON.stringify(config.migrations) === JSON.stringify([{tag:"market-stream-v1",new_sqlite_classes:["MarketStreamRoom"]}]), "MarketStreamRoom must be introduced through an explicit SQLite Durable Object migration.");
assert(config.previews && typeof config.previews === "object", "Cloudflare previews configuration must remain explicit.");
assert(config.vars?.NIVEDGE_EDGE_ABUSE_ENABLED === "false", "Stable development edge budget must remain explicitly inactive until a separately reviewed activation.");
assert(config.previews?.vars?.NIVEDGE_EDGE_ABUSE_ENABLED === "false", "Preview edge budget must remain explicitly inactive until a separately reviewed activation.");
assert(config.vars?.NIVEDGE_MAINTENANCE_MODE === "false", "Stable development maintenance mode must remain explicitly disabled by default.");
assert(config.previews?.vars?.NIVEDGE_MAINTENANCE_MODE === "false", "Preview maintenance mode must remain explicitly disabled by default.");
assert(!config.ratelimits && !config.previews?.ratelimits, "Tracked config must not provision unapproved Cloudflare rate-limit namespaces.");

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
  "worker-request-budget.mjs",
  "worker-maintenance.mjs",
  "node scripts/probe-preview-private-budget.mjs",
  'bash scripts/probe-market-stream-websocket.sh "${{ steps.preview.outputs.preview_url }}"',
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

assert(
  /name:\s*Explain missing Cloudflare credentials[\s\S]{0,180}continue-on-error:\s*true/.test(workflow),
  "Missing-credential PR comments must remain non-blocking because deployment readiness is enforced by separate hard gates."
);
assert(
  /name:\s*Comment Cloudflare Preview URL[\s\S]{0,180}continue-on-error:\s*true/.test(workflow),
  "Preview URL PR comments must remain non-blocking because build, health, security and WebSocket probes are the deployment gates."
);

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

const correlationIndex = worker.indexOf("correlateWorkerRequest(request)");
const maintenanceIndex = worker.indexOf("checkWorkerMaintenance(correlated.request, env)");
const budgetIndex = worker.indexOf("await checkEdgeRequestBudget(correlated.request, env)");
const handlerIndex = worker.indexOf("await handler.fetch(correlated.request, env, ctx)");
assert(
  correlationIndex >= 0 &&
    maintenanceIndex > correlationIndex &&
    budgetIndex > maintenanceIndex &&
    handlerIndex > budgetIndex,
  "Correlation must be established before maintenance, edge request budgeting and OpenNext application routing."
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
