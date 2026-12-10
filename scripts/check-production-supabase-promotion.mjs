import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const manifestPath = process.env.NIVEDGE_PRODUCTION_PROMOTION_MANIFEST || "supabase/production-persistence-promotion.json";
const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const hash = (value) => createHash("sha256").update(value).digest("hex");

assert.ok(existsSync(manifestPath), "Production persistence promotion manifest is required.");
const manifest = JSON.parse(read(manifestPath));

assert.equal(manifest.schema, "nivedge-production-persistence-promotion/v1");
assert.equal(manifest.project_ref, "ankuegrccqbzylznemes");
assert.equal(manifest.project_name, "NIVEDGE Production");
assert.equal(manifest.organization_id, "eozsadswklquykxkviia");
assert.equal(manifest.region, "ap-south-1");
assert.equal(manifest.mode, "schema_only");
assert.equal(manifest.production_schema_apply_approved, true);

for (const field of [
  "production_runtime_binding_approved",
  "customer_auth_enabled",
  "protected_auth_acceptance_enabled",
  "public_registration_approved",
  "privileged_supabase_key_binding_approved",
  "broker_provider_access_approved",
  "broker_runtime_login_approved",
  "background_evaluation_approved",
  "notification_delivery_approved"
]) {
  assert.equal(manifest[field], false, `${field} must remain false during schema-only promotion.`);
}

assert.equal(manifest.development_project_ref, "pnnnujpxugsuiqmcatcz");
assert.ok(!manifest.forbidden_project_refs.includes(manifest.project_ref));
assert.ok(!manifest.forbidden_project_refs.includes(manifest.development_project_ref));
assert.deepEqual(manifest.forbidden_project_refs, ["cnpsvfpcxbrygynihlxs"]);

const migrationsDir = "supabase/migrations";
const actualSql = readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort();
const expectedMigrations = manifest.migrations.map((item) => item.file);
const expectedMarkers = manifest.development_only_history_markers;
assert.equal(new Set(expectedMigrations).size, expectedMigrations.length, "Duplicate production migration.");
assert.equal(new Set(expectedMarkers).size, expectedMarkers.length, "Duplicate development history marker.");
assert.deepEqual([...expectedMigrations, ...expectedMarkers].sort(), actualSql, "Production manifest must account for every executable migration and every development-only history marker.");

for (const item of manifest.migrations) {
  assert.match(item.sha256_lf, /^[a-f0-9]{64}$/);
  const sql = read(join(migrationsDir, item.file));
  assert.equal(hash(sql), item.sha256_lf, `Production migration drift: ${item.file}`);
  assert.ok(!/^\s*--\s*Baseline marker only/m.test(sql), `Production migration cannot be a development history marker: ${item.file}`);
}

for (const marker of expectedMarkers) {
  const sql = read(join(migrationsDir, marker));
  assert.ok(sql.split("\n").every((line) => !line.trim() || line.trim().startsWith("--")), `Development history marker must remain comment-only: ${marker}`);
  assert.ok(sql.includes("Baseline marker only"), `Missing baseline marker label: ${marker}`);
}

const devManifests = [
  "supabase/m001-promotion.json",
  "supabase/development-paper-promotion.json",
  "supabase/development-expert-promotion.json",
  "supabase/development-opportunity-promotion.json",
  "supabase/development-publication-paper-promotion.json",
  "supabase/development-broker-promotion.json",
  "supabase/development-broker-runtime-promotion.json",
  "supabase/development-broker-maintenance-promotion.json",
  "supabase/development-market-monitoring-promotion.json"
];
for (const path of devManifests) {
  const development = JSON.parse(read(path));
  assert.equal(development.project_ref, manifest.development_project_ref, `Development project drift in ${path}`);
  assert.equal(development.production_approved, false, `Development manifest must not become production approval: ${path}`);
}

const broker = JSON.parse(read("supabase/development-broker-promotion.json"));
const runtime = JSON.parse(read("supabase/development-broker-runtime-promotion.json"));
const maintenance = JSON.parse(read("supabase/development-broker-maintenance-promotion.json"));
const monitoring = JSON.parse(read("supabase/development-market-monitoring-promotion.json"));
assert.equal(broker.provider_access, false);
assert.equal(broker.runtime_grants, false);
assert.equal(runtime.provider_access, false);
assert.equal(runtime.runtime_login_enabled, false);
assert.equal(maintenance.scheduled, false);
assert.equal(maintenance.runtime_grants, false);
assert.equal(monitoring.background_evaluation_enabled, false);
assert.equal(monitoring.notification_delivery_enabled, false);

console.log(`Production Supabase schema promotion verified: ${manifest.migrations.length} reviewed migrations for ${manifest.project_ref}; runtime/Auth/broker/background activation remains disabled.`);
