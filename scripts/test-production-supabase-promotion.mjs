import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const source = JSON.parse(readFileSync("supabase/production-persistence-promotion.json", "utf8"));
const dir = mkdtempSync(join(tmpdir(), "nivedge-prod-promotion-"));
const run = (mutate) => {
  const candidate = structuredClone(source);
  mutate(candidate);
  const path = join(dir, "manifest.json");
  writeFileSync(path, JSON.stringify(candidate, null, 2));
  return spawnSync(process.execPath, ["scripts/check-production-supabase-promotion.mjs"], {
    env: { ...process.env, NIVEDGE_PRODUCTION_PROMOTION_MANIFEST: path },
    encoding: "utf8"
  });
};

try {
  let result = run(() => {});
  assert.equal(result.status, 0, result.stderr);

  for (const [name, mutate] of [
    ["foreign project", (m) => { m.project_ref = "cnpsvfpcxbrygynihlxs"; }],
    ["development project", (m) => { m.project_ref = "pnnnujpxugsuiqmcatcz"; }],
    ["runtime binding", (m) => { m.production_runtime_binding_approved = true; }],
    ["public auth", (m) => { m.customer_auth_enabled = true; }],
    ["public registration", (m) => { m.public_registration_approved = true; }],
    ["broker access", (m) => { m.broker_provider_access_approved = true; }],
    ["background delivery", (m) => { m.notification_delivery_approved = true; }],
    ["hash drift", (m) => { m.migrations[0].sha256_lf = "0".repeat(64); }],
    ["missing migration", (m) => { m.migrations.pop(); }]
  ]) {
    result = run(mutate);
    assert.notEqual(result.status, 0, `Invalid production promotion accepted: ${name}`);
  }

  console.log("Production Supabase promotion adversarial tests passed.");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
