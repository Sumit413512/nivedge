import fs from "node:fs";

const workflow = fs.readFileSync(".github/workflows/cloudflare-development.yml", "utf8");

const required = [
  "branches: [main]",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ACCOUNT_ID",
  "user/tokens/verify",
  "accounts/$CLOUDFLARE_ACCOUNT_ID/tokens/verify",
  "npm run cloudflare:prepare",
  "npm run cloudflare:build:prepared",
  "Enable stable workers.dev development target",
  '"enabled":true',
  "/workers/workers/nivedge",
  "npx --no-install wrangler deploy --name nivedge",
  "Resolve stable workers.dev development URL",
  "/workers/subdomain",
  "https://nivedge.$account_subdomain.workers.dev",
  "/healthz",
  "development_url"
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
const deployIndex = workflow.indexOf("npx --no-install wrangler deploy --name nivedge");
const resolveUrlIndex = workflow.indexOf("Resolve stable workers.dev development URL");
const subdomainApiIndex = workflow.indexOf("/workers/subdomain");
const healthIndex = workflow.indexOf("/healthz");

if (
  !(
    buildIndex >= 0 &&
    deployIndex > buildIndex &&
    resolveUrlIndex > deployIndex &&
    subdomainApiIndex > deployIndex &&
    healthIndex > resolveUrlIndex
  )
) {
  throw new Error(
    "Cloudflare development must build, deploy, resolve workers.dev URL from API state, then health-probe in that order."
  );
}

if (/grep[^\n]*workers\.dev/i.test(workflow)) {
  throw new Error(
    "Cloudflare development must not scrape a workers.dev URL from CLI output."
  );
}

console.log("Cloudflare development deployment invariants passed.");
