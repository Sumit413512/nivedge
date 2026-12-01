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
  'node scripts/probe-cloudflare-development.mjs "$DEVELOPMENT_URL"',
  'bash scripts/probe-market-stream-websocket.sh "$DEVELOPMENT_URL"'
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
  "CLOUDFLARE_EMAIL"
];

for (const marker of forbidden) {
  if (workflow.includes(marker)) {
    throw new Error(`Cloudflare development workflow contains forbidden deployment behavior: ${marker}`);
  }
}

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
const websocketProbeIndex = workflow.indexOf('bash scripts/probe-market-stream-websocket.sh "$DEVELOPMENT_URL"');
const summaryIndex = workflow.indexOf("Publish deployment summary");

if (
  !(
    buildIndex >= 0 &&
    deployIndex > buildIndex &&
    routeEnableIndex > deployIndex &&
    scriptSubdomainApiIndex > deployIndex &&
    resolveUrlIndex > routeEnableIndex &&
    subdomainApiIndex > routeEnableIndex &&
    healthIndex > resolveUrlIndex &&
    privacyProbeIndex > healthIndex &&
    websocketProbeIndex > privacyProbeIndex &&
    summaryIndex > websocketProbeIndex
  )
) {
  throw new Error(
    "Cloudflare development must build, deploy, enable the stable script route, resolve workers.dev URL from API state, then health-probe in that order."
  );
}

if (/grep[^\n]*workers\.dev/i.test(workflow)) {
  throw new Error(
    "Cloudflare development must not scrape a workers.dev URL from CLI output."
  );
}

await testProbeDevelopment();
console.log("Cloudflare development deployment invariants passed.");
