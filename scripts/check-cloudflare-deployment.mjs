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
assert(config.main === ".open-next/worker.js", "Cloudflare Worker entry must remain the OpenNext worker.");
assert(config.compatibility_date === "2026-09-28", "Cloudflare compatibility date must remain explicit and reviewed.");
assert(Array.isArray(config.compatibility_flags) && config.compatibility_flags.includes("nodejs_compat"), "Cloudflare deployment must retain nodejs_compat.");
assert(config.workers_dev === false, "Cloudflare production workers.dev route must remain disabled for preview-only foundation.");
assert(config.preview_urls === true, "Cloudflare Preview URLs must remain explicitly enabled.");
assert(config.assets?.directory === ".open-next/assets", "Cloudflare assets directory must remain .open-next/assets.");
assert(config.assets?.binding === "ASSETS", "Cloudflare assets binding must remain ASSETS.");
assert(config.observability?.enabled === true, "Cloudflare Worker observability must remain enabled.");
assert(config.previews && typeof config.previews === "object", "Cloudflare previews configuration must remain explicit.");

assert(
  pkg.scripts["cloudflare:prepare"] ===
    "npm install --no-save --package-lock=false @opennextjs/cloudflare@1.20.6 wrangler@4.142.0",
  "Cloudflare tooling preparation must remain exact-pinned and lockfile-neutral."
);
assert(
  pkg.scripts["cloudflare:build:prepared"] ===
    "next build --webpack && opennextjs-cloudflare build --skipNextBuild",
  "Prepared Cloudflare build must explicitly create a Next 16 Webpack output before OpenNext adaptation."
);
assert(
  pkg.scripts["cloudflare:build"] ===
    "npm run cloudflare:prepare && npm run cloudflare:build:prepared",
  "Cloudflare build must prepare pinned tooling before the prepared worker build."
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
  "user/tokens/verify",
  "accounts/$CLOUDFLARE_ACCOUNT_ID/tokens/verify",
  "Ensure undeployed Cloudflare Worker identity exists",
  "Ensure preview-only workers.dev host exists",
  "/workers/subdomain",
  "nivedge-sumit413512",
  "\"enabled\":false",
  "\"previews_enabled\":true",
  "/workers/workers?per_page=100",
  "\"name\":\"nivedge\"",
  "npm run cloudflare:build:prepared",
  "npx --no-install wrangler preview",
  "wrangler-preview-output.txt",
  "Cloudflare created the Preview but returned no public URL.",
  "/healthz",
  "pull-requests: write",
  "cancel-in-progress: true"
]) {
  assert(workflow.includes(required), `Cloudflare Preview workflow missing: ${required}`);
}

assert(!workflow.includes("client_secret"), "Cloudflare workflow must never contain application client secrets.");
assert(!workflow.includes("access_token:"), "Cloudflare workflow must never commit access tokens.");
assert(gitignore.includes(".open-next/"), "OpenNext build output must stay ignored.");
assert(gitignore.includes(".wrangler/"), "Wrangler local state must stay ignored.");

console.log("Cloudflare deployment checks passed: pinned OpenNext/Wrangler preview build, explicit Worker runtime settings, same-repo secret boundary and health probe are intact.");

const credentialCheckIndex = workflow.indexOf("id: cloudflare_auth");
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

const previewHostIndex = workflow.indexOf("Ensure preview-only workers.dev host exists");
assert(
  previewHostIndex > workerBootstrapIndex &&
    workerBuildIndex > previewHostIndex,
  "Preview-only workers.dev host setup must run after Worker bootstrap and before the Worker build."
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
  workflow.includes('wrangler preview delete --worker-name "nivedge"') &&
    workflow.includes("--skip-confirmation"),
  "Cloudflare preview cleanup must bind the parent nivedge Worker and use the supported non-interactive confirmation flag."
);
