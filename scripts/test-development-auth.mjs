import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";

const temp = mkdtempSync(join(tmpdir(), "nivedge-development-auth-"));
try {
  const tsc = resolve("node_modules", "typescript", "bin", "tsc");
  const compiled = spawnSync(process.execPath, [tsc, "src/modules/identity/development-auth.ts", "--target", "ES2022", "--module", "commonjs", "--outDir", temp, "--skipLibCheck", "--ignoreConfig", "--types", "node"], { encoding: "utf8", windowsHide: true });
  assert.equal(compiled.status, 0, compiled.stderr + compiled.stdout);
  const { isDevelopmentAuthConfig: enabled, isApprovedDevelopmentUser: approved, isDevelopmentMutationOrigin: origin, parseDevelopmentProfile: parse } = createRequire(import.meta.url)(join(temp, "development-auth.js"));
  const config = { appEnv: "nivedge-development", siteUrl: "https://nivedge.jagtapsumit192005.workers.dev", supabaseUrl: "https://pnnnujpxugsuiqmcatcz.supabase.co", supabasePublishableKey: "sb_publishable_test_configuration" };
  assert.equal(enabled(config), true);
  for (const mutation of [{ appEnv: "production" }, { appEnv: "development" }, { supabaseUrl: "https://cnpsvfpcxbrygynihlxs.supabase.co" }, { supabaseUrl: "https://unknown.supabase.co" }, { siteUrl: "https://nivedge.vercel.app" }, { supabasePublishableKey: "sb_secret_invalid" }, { supabasePublishableKey: undefined }]) assert.equal(enabled({ ...config, ...mutation }), false);
  assert.equal(approved({ app_metadata: { nivedge_development: true } }), true);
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
} finally {
  assert.ok(resolve(temp).startsWith(resolve(tmpdir()) + sep));
  rmSync(temp, { recursive: true, force: true });
}
