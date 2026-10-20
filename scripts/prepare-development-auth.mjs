import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

// The publishable key is public client configuration, not a privileged credential.
// Only the development deployment workflow calls this; other builds remain gated.
const config = JSON.parse(readFileSync("config/development-supabase.json", "utf8"));
assert.equal(config.projectRef, "pnnnujpxugsuiqmcatcz");
assert.equal(config.url, "https://pnnnujpxugsuiqmcatcz.supabase.co");
assert.equal(config.siteUrl, "https://nivedge.jagtapsumit192005.workers.dev");
assert.match(config.publishableKey, /^sb_publishable_[A-Za-z0-9_-]+$/);
writeFileSync(".env.production.local", `NEXT_PUBLIC_APP_ENV=nivedge-development\nNEXT_PUBLIC_SITE_URL=${config.siteUrl}\nNEXT_PUBLIC_SUPABASE_URL=${config.url}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${config.publishableKey}\n`);
console.log("Prepared dedicated development public Auth configuration; no privileged keys used.");
