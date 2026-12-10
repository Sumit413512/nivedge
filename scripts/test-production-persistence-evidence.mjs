import assert from "node:assert/strict";
import { validateProductionPersistenceEvidence } from "./production-persistence-evidence-policy.mjs";

const readiness = {
  production_supabase_project_ref: "ankuegrccqbzylznemes",
  schema_migrations_verified: true,
  rls_and_grants_verified: true,
  security_advisors_verified: true,
  performance_advisors_verified: true,
  health_checks_verified: true,
  backup_restore_verified: false,
};
const promotion = {
  project_ref: "ankuegrccqbzylznemes",
  migrations: Array.from({ length: 17 }, (_, i) => ({
    file: i === 16 ? "20261210120000_broker_read_credentials_fk_index.sql" : `migration_${i}.sql`,
  })),
};
const evidence = {
  schema: "nivedge-production-persistence-acceptance-evidence/v1",
  issue: "#16",
  status: "reviewed",
  production_supabase_project_ref: "ankuegrccqbzylznemes",
  source_git_sha: "a".repeat(40),
  observed_at_utc: "2026-12-10T11:44:08.560Z",
  migration_receipts: 17,
  last_migration: { version: "20261210114353", name: "20261210120000_broker_read_credentials_fk_index" },
  managed_tables: 27,
  managed_tables_without_rls: 0,
  managed_policies: 29,
  auth_users: 0,
  private_browser_table_grants: 0,
  runtime_boundary: {
    customer_auth_enabled: false,
    protected_auth_acceptance_enabled: false,
    supabase_runtime_bound: false,
    public_registration_enabled: false,
    privileged_supabase_key_bound: false,
  },
  advisor_summary: {
    security: { verified: true, warn_or_error: 0 },
    performance: { verified: true, warn_or_error: 0, unindexed_foreign_keys: 0 },
    health: { verified: true, warn_or_error: 0 },
  },
  hosted_backup_restore_verified: false,
  checks: Object.fromEntries([
    "schema_migrations_verified",
    "rls_and_grants_verified",
    "security_advisors_verified",
    "performance_advisors_verified",
    "health_checks_verified",
  ].map((field) => [field, { passed: true, evidence_ref: `supabase:test:${field}` }])),
};

assert.deepEqual(validateProductionPersistenceEvidence({ evidence, readiness, promotion }), []);

for (const mutate of [
  (e) => { e.status = "collected_unreviewed"; },
  (e) => { e.production_supabase_project_ref = "cnpsvfpcxbrygynihlxs"; },
  (e) => { e.migration_receipts = 16; },
  (e) => { e.managed_tables_without_rls = 1; },
  (e) => { e.auth_users = 1; },
  (e) => { e.private_browser_table_grants = 1; },
  (e) => { e.runtime_boundary.public_registration_enabled = true; },
  (e) => { e.advisor_summary.performance.unindexed_foreign_keys = 1; },
  (e) => { e.advisor_summary.security.warn_or_error = 1; },
]) {
  const candidate = structuredClone(evidence);
  mutate(candidate);
  assert.ok(
    validateProductionPersistenceEvidence({ evidence: candidate, readiness, promotion }).length > 0,
    "Unsafe Production persistence evidence must fail closed."
  );
}

console.log("Production persistence evidence policy tests passed.");
