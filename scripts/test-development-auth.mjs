import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";

const temp = mkdtempSync(join(tmpdir(), "nivedge-development-auth-"));
try {
  const tsc = resolve("node_modules", "typescript", "bin", "tsc");
  const compiled = spawnSync(process.execPath, [tsc, "src/modules/identity/development-auth.ts", "src/modules/identity/customer-auth.ts", "--target", "ES2022", "--module", "commonjs", "--outDir", temp, "--skipLibCheck", "--ignoreConfig", "--types", "node"], { encoding: "utf8", windowsHide: true });
  assert.equal(compiled.status, 0, compiled.stderr + compiled.stdout);
  const { isDevelopmentAuthConfig: enabled, isApprovedDevelopmentUser: approved, isDevelopmentMutationOrigin: origin, parseDevelopmentProfile: parse } = createRequire(import.meta.url)(join(temp, "development-auth.js"));
  const config = { appEnv: "nivedge-development", siteUrl: "https://nivedge.jagtapsumit192005.workers.dev", supabaseUrl: "https://pnnnujpxugsuiqmcatcz.supabase.co", supabasePublishableKey: "sb_publishable_test_configuration" };
  assert.equal(enabled(config), true);
  const local = {...config, appEnv:"nivedge-product-rehearsal", siteUrl:"http://127.0.0.1:3100", supabaseUrl:"http://127.0.0.1:55431"};
  assert.equal(enabled(local,"development"),true);
  for (const mode of [undefined,"production","test"]) assert.equal(enabled(local,mode),false);
  for (const mutation of [{siteUrl:"http://localhost:3100"},{supabaseUrl:config.supabaseUrl},{supabaseUrl:"http://127.0.0.1:55432"},{supabasePublishableKey:"sb_secret_fixture"},{appEnv:"nivedge-development"}]) assert.equal(enabled({...local,...mutation},"development"),false);
  for (const mutation of [{ appEnv: "production" }, { appEnv: "development" }, { supabaseUrl: "https://cnpsvfpcxbrygynihlxs.supabase.co" }, { supabaseUrl: "https://unknown.supabase.co" }, { siteUrl: "https://nivedge.vercel.app" }, { supabasePublishableKey: "sb_secret_invalid" }, { supabasePublishableKey: undefined }]) assert.equal(enabled({ ...config, ...mutation }), false);
  assert.equal(approved({ app_metadata: { nivedge_development: true } }), true);
  const clock=Date.parse("2026-11-25T00:00:00Z");
  for(const banned_until of ["2026-11-26T00:00:00Z","malformed",123])assert.equal(approved({app_metadata:{nivedge_development:true},banned_until},clock),false);
  assert.equal(approved({app_metadata:{nivedge_development:true},banned_until:"2026-11-24T00:00:00Z"},clock),true);
  assert.equal(approved({app_metadata:null}),false);
  for(const site of ["cross-site","same-site","none","invalid"])assert.equal(origin(config.siteUrl,"nivedge.jagtapsumit192005.workers.dev","production",site),false);
  assert.equal(origin(config.siteUrl,"nivedge.jagtapsumit192005.workers.dev","production","same-origin"),true);
  for (const user of [null, { app_metadata: {} }, { app_metadata: { nivedge_development: "true" } }, { app_metadata: {}, user_metadata: { nivedge_development: true } }, { is_anonymous: true, app_metadata: { nivedge_development: true } }]) assert.equal(approved(user), false);
  assert.equal(origin(config.siteUrl, "nivedge.jagtapsumit192005.workers.dev", "production"), true);
  assert.equal(origin("http://127.0.0.1:3100", "127.0.0.1:3100", "development"), true);
  for (const values of [[null, "nivedge.jagtapsumit192005.workers.dev", "production"], ["https://untrusted.example", "nivedge.jagtapsumit192005.workers.dev", "production"], [config.siteUrl, "untrusted.example", "production"], ["http://127.0.0.1:3100", "127.0.0.1:3100", "production"]]) assert.equal(origin(...values), false);
  assert.deepEqual(parse({ display_name: "  Owner  " }), { display_name: "Owner" });
  assert.deepEqual(parse({ display_name: null }), { display_name: null });
  assert.ok(parse({ display_name: "😀".repeat(120) }));
  for (const value of [null, [], {}, { display_name: "" }, { display_name: "  " }, { display_name: 3 }, { display_name: "a".repeat(121) }, { display_name: "Owner", id: "other" }, { display_name: "Owner", updated_at: "spoofed" }]) assert.equal(parse(value), null);
  const dev = readFileSync(".github/workflows/cloudflare-development.yml", "utf8");
  assert.ok(dev.includes("node scripts/prepare-development-auth.mjs"));
  for (const path of [".github/workflows/ci.yml", ".github/workflows/cloudflare-preview.yml"]) assert.ok(!readFileSync(path, "utf8").includes("node scripts/prepare-development-auth.mjs"));
  for (const path of ["src/lib/supabase/server.ts", "src/lib/supabase/proxy.ts", "src/lib/supabase/browser.ts"]) assert.ok(readFileSync(path, "utf8").includes('secure: process.env.NODE_ENV === "production"'));
  console.log("Development Auth boundary tests passed: exact environment/project, trusted approval metadata, origin/host checks, payload minimization and deployment separation.");
  const { getCustomerAuthSettings, isVerifiedCustomer, parseAccountEmail, parseEmailCode } = createRequire(import.meta.url)(join(temp, "customer-auth.js"));
  const publicConfig = {
    ...config,
    appEnv: "nivedge-production",
    siteUrl: "https://nivedge.example",
    supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co",
  };
  assert.deepEqual(getCustomerAuthSettings(publicConfig, "true", "test-widget-key", "nivedge.example"), { origin: publicConfig.siteUrl, turnstileSiteKey: "test-widget-key" });
  for (const candidate of [
    [{ ...publicConfig, appEnv: "nivedge-development" }, "true", "test-widget-key", "nivedge.example"],
    [{ ...publicConfig, supabaseUrl: config.supabaseUrl }, "true", "test-widget-key", "nivedge.example"],
    [{ ...publicConfig, supabasePublishableKey: "sb_secret_fixture" }, "true", "test-widget-key", "nivedge.example"],
    [{ ...publicConfig, siteUrl: "http://nivedge.example" }, "true", "test-widget-key", "nivedge.example"],
    [publicConfig, undefined, "test-widget-key", "nivedge.example"],
    [publicConfig, "true", undefined, "nivedge.example"],
    [publicConfig, "true", "1x00000000000000000000AA", "nivedge.example"],
    [publicConfig, "true", "test-widget-key", "preview.example"],
    [publicConfig, "true", "test-widget-key", null],
  ]) assert.equal(getCustomerAuthSettings(...candidate), null);
  const customer = { email: "reader@example.com", email_confirmed_at: "2026-11-23T00:00:00Z", role: "authenticated" };
  assert.equal(isVerifiedCustomer(customer), true);
  for (const user of [null, { ...customer, email_confirmed_at: undefined }, { ...customer, is_anonymous: true }, { ...customer, role: "anon" }, { ...customer, email: "" }]) assert.equal(isVerifiedCustomer(user), false);
  assert.equal(parseAccountEmail(" READER@example.com "), customer.email);
  for (const email of [null, "", "name example.com", "x@local", "x".repeat(255) + "@example.com", "two@@example.com"]) assert.equal(parseAccountEmail(email), null);
  assert.equal(parseEmailCode(" 002786 "), "002786");
  for (const code of [null, "12345", "1234567", "123-56", "１２３４５６"]) assert.equal(parseEmailCode(code), null);
  console.log("Public account tests passed: canonical host, separate environment, bot protection configuration, confirmed identity, email and one-time code validation.");
} finally {
  assert.ok(resolve(temp).startsWith(resolve(tmpdir()) + sep));
  rmSync(temp, { recursive: true, force: true });
}
