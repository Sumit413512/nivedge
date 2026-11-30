import "./test-worker-response-security.mjs";
import fs from "node:fs";
import { testProbeDevelopment } from "./probe-cloudflare-development.mjs";

const workflow = fs.readFileSync(".github/workflows/cloudflare-development.yml", "utf8");

const required = [
  "branches: [main]",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ACCOUNT_ID",
  "user/tokens/verify",
  "accounts/$CLOUDFLARE_ACCOUNT_ID/tokens/verify",
  "npm run cloudflare:prepare",
  "npm run check:cloudflare-tooling-audit",
  "npm run cloudflare:build:prepared",
  "Capture current development rollback target",
  "/workers/scripts/nivedge/deployments?per_page=20",
  "node scripts/cloudflare-deployment-evidence.mjs capture-before",
  "Verify development rollback target remains available",
  "verify-after",
  "Previous 100% Worker version retained as immediate rollback candidate: PASS",
  "Enable stable workers.dev script route",
  '"enabled":true',
  "/workers/scripts/nivedge/subdomain",
  "npx --no-install wrangler deploy --name nivedge",
  "Resolve stable workers.dev development URL",
  "/workers/subdomain",
  "https://nivedge.$account_subdomain.workers.dev",
  "for attempt in {1..12}",
  "sleep 5",
  "/healthz",
  "development_url",
  'node scripts/probe-cloudflare-development.mjs "$DEVELOPMENT_URL"'
];

for (const marker of required) {
  if (!workflow.includes(marker)) {
    throw new Error(`Cloudflare development workflow is missing required marker: ${marker}`);
  }
}

const forbidden = [
  "--route",
  "custom_domain",
  "routes:",
  "CLOUDFLARE_API_KEY",
  "CLOUDFLARE_EMAIL",
  "wrangler rollback"
];

for (const marker of forbidden) {
  if (workflow.includes(marker)) {
    throw new Error(`Cloudflare development workflow contains forbidden deployment behavior: ${marker}`);
  }
}

const rollbackCaptureIndex = workflow.indexOf("Capture current development rollback target");
const rollbackCaptureScriptIndex = workflow.indexOf("cloudflare-deployment-evidence.mjs capture-before");
const buildIndex = workflow.indexOf("npm run cloudflare:build:prepared");
const toolingAuditIndex = workflow.indexOf("npm run check:cloudflare-tooling-audit");
const toolingPrepareIndex = workflow.indexOf("npm run cloudflare:prepare");
if (!(toolingAuditIndex >= 0 && toolingPrepareIndex > toolingAuditIndex && buildIndex > toolingPrepareIndex)) {
  throw new Error("Cloudflare development must audit tooling before preparation and build.");
}
const deployIndex = workflow.indexOf("npx --no-install wrangler deploy --name nivedge");
const routeEnableIndex = workflow.indexOf("Enable stable workers.dev script route");
const scriptSubdomainApiIndex = workflow.indexOf("/workers/scripts/nivedge/subdomain");
const resolveUrlIndex = workflow.indexOf("Resolve stable workers.dev development URL");
const subdomainApiIndex = workflow.indexOf("/workers/subdomain");
const healthIndex = workflow.indexOf("/healthz");
const privacyProbeIndex = workflow.indexOf("node scripts/probe-cloudflare-development.mjs");
const rollbackVerifyIndex = workflow.indexOf("Verify development rollback target remains available");
const rollbackVerifyScriptIndex = workflow.indexOf("verify-after");
const summaryIndex = workflow.indexOf("Publish deployment summary");

if (
  !(
    rollbackCaptureIndex >= 0 &&
    rollbackCaptureScriptIndex > rollbackCaptureIndex &&
    buildIndex > rollbackCaptureScriptIndex &&
    deployIndex > buildIndex &&
    routeEnableIndex > deployIndex &&
    scriptSubdomainApiIndex > deployIndex &&
    resolveUrlIndex > routeEnableIndex &&
    subdomainApiIndex > routeEnableIndex &&
    healthIndex > resolveUrlIndex &&
    privacyProbeIndex > healthIndex &&
    rollbackVerifyIndex > privacyProbeIndex &&
    rollbackVerifyScriptIndex > rollbackVerifyIndex &&
    summaryIndex > rollbackVerifyScriptIndex
  )
) {
  throw new Error(
    "Cloudflare development must capture the active rollback baseline, build/deploy, enable the stable route, health/privacy probe, then verify the prior version remains available before publishing success."
  );
}

if (/grep[^\n]*workers\.dev/i.test(workflow)) {
  throw new Error(
    "Cloudflare development must not scrape a workers.dev URL from CLI output."
  );
}

await testProbeDevelopment();
console.log("Cloudflare development deployment invariants passed.");
