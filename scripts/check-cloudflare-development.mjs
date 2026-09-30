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
  "/healthz",
  "deployment_url"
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
const healthIndex = workflow.indexOf("/healthz");

if (!(buildIndex >= 0 && deployIndex > buildIndex && healthIndex > deployIndex)) {
  throw new Error("Cloudflare development must build, deploy, then health-probe in that order.");
}

console.log("Cloudflare development deployment invariants passed.");
