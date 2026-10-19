import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { buildHarness, DEVELOPMENT_REF, tables } from "./m001-rehearsal.mjs";

const evidence = JSON.parse(readFileSync("supabase/tests/m001_rehearsal_evidence.json", "utf8"));
const cases = JSON.parse(readFileSync("supabase/tests/m001_rls_cases.json", "utf8"));
assert.equal(evidence.project_ref, DEVELOPMENT_REF);
assert.equal(evidence.environment, "dedicated-development");
for (const path of ["supabase/drafts/001_core_identity_compliance.sql", "scripts/m001-rehearsal.mjs", "supabase/tests/m001_rls_cases.json"]) {
  const hash = createHash("sha256").update(readFileSync(path, "utf8").replaceAll("\r\n", "\n")).digest("hex");
  assert.equal(hash, evidence.source_sha256_lf[path], `Database rehearsal evidence is stale for ${path}; rerun before claiming a pass.`);
}
const payload = buildHarness(cases, DEVELOPMENT_REF).match(/jsonb_array_elements\('((?:[^']|'')*)'::jsonb\)/)[1];
const expected = JSON.parse(payload.replaceAll("''", "'"));
assert.equal(evidence.results.results.length, expected.length);
for (const [i, result] of evidence.results.results.entries()) {
  const step = expected[i];
  assert.deepEqual(result, { id: step.id, subtest: step.subtest, role: step.role, sqlstate: step.state, rows: step.rows, passed: true });
}
const repeated = evidence.cycles.filter((c) => c.draft === "repaired");
assert.equal(repeated.length, 2);
assert.ok(repeated.every((c) => c.cases === 39 && c.assertions === 66 && c.passed && c.cleanup === "passed"));
assert.deepEqual(evidence.final_baseline, { auth_users: 0, private_schema: 0, public_objects: 0 });
const inventory = evidence.inventory;
assert.deepEqual(inventory.tables.map((t) => t.name).sort(), [...tables].sort());
assert.ok(inventory.tables.every((t) => t.rls));
assert.equal(inventory.policies.length, 10);
assert.equal(inventory.triggers.length, 4);
assert.equal(inventory.indexes.length, 16);
assert.equal(inventory.auth_users + inventory.product_rows, 0);
for (const table of tables) {
  const grants = inventory.table_grants.filter((g) => g.table === table);
  assert.deepEqual(grants.filter((g) => g.role === "service_role").map((g) => g.privilege).sort(), ["DELETE", "INSERT", "SELECT", "UPDATE"]);
  assert.deepEqual(grants.filter((g) => g.role === "authenticated").map((g) => g.privilege), ["SELECT"]);
  assert.deepEqual(grants.filter((g) => g.role === "anon").map((g) => g.privilege), table === "terms_versions" ? ["SELECT"] : []);
  assert.ok(grants.every((g) => ["anon", "authenticated", "service_role"].includes(g.role)));
}
assert.deepEqual(inventory.column_grants.map((g) => `${g.table}.${g.column}:${g.privilege}`).sort(), ["profiles.display_name:INSERT", "profiles.display_name:UPDATE", "profiles.id:INSERT", "user_consents.accepted_via:INSERT", "user_consents.terms_version_id:INSERT", "user_consents.user_id:INSERT"].sort());
assert.equal(inventory.private_function.security_definer, false);
assert.equal(inventory.private_function.anon_execute, false);
assert.equal(inventory.private_function.authenticated_execute, false);
assert.deepEqual(evidence.security_advisors.result.lints, []);
assert.ok(evidence.performance_advisors.result.lints.every((l) => l.name === "unused_index" && l.level === "INFO"));
assert.equal(evidence.development_migration_receipts.length, 6);
assert.equal(evidence.boundaries.production_untouched, true);
assert.equal(evidence.boundaries.placeai_untouched, true);
assert.equal(evidence.boundaries.source_migration_promoted, false);
assert.equal(evidence.boundaries.application_connection_enabled, false);
console.log("M001 database evidence verified: 39 cases / 66 assertions, two matching repaired-schema cycles, least-privilege inventory and empty restored baseline. This checks saved evidence; it does not contact a database.");
