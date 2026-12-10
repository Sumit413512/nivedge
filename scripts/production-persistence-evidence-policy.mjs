export const PRODUCTION_PERSISTENCE_EVIDENCE_SCHEMA =
  "nivedge-production-persistence-acceptance-evidence/v1";

export const PRODUCTION_PERSISTENCE_EVIDENCE_STATUSES = Object.freeze([
  "not_collected",
  "collected_unreviewed",
  "reviewed",
]);

export const PRODUCTION_PERSISTENCE_READINESS_FIELDS = Object.freeze([
  "schema_migrations_verified",
  "rls_and_grants_verified",
  "security_advisors_verified",
  "performance_advisors_verified",
  "health_checks_verified",
]);

function validIsoInstant(value) {
  if (typeof value !== "string") return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}

function validEvidenceRef(value) {
  return typeof value === "string" &&
    value.length >= 1 &&
    value.length <= 240 &&
    !/[\r\n]/.test(value) &&
    !/(?:access_token|refresh_token|session_cookie|captcha_token|otp_value|authorization:|bearer\s|sb_secret_)/i.test(value);
}

export function validateProductionPersistenceEvidence({
  evidence,
  readiness,
  promotion,
}) {
  const errors = [];

  if (evidence?.schema !== PRODUCTION_PERSISTENCE_EVIDENCE_SCHEMA) {
    errors.push("Production persistence evidence schema changed unexpectedly.");
  }
  if (evidence?.issue !== "#16") {
    errors.push("Production persistence evidence must remain bound to issue #16.");
  }
  if (!PRODUCTION_PERSISTENCE_EVIDENCE_STATUSES.includes(evidence?.status)) {
    errors.push("Production persistence evidence status must use a reviewed lifecycle state.");
  }
  if (evidence?.production_supabase_project_ref !== readiness?.production_supabase_project_ref ||
      evidence?.production_supabase_project_ref !== promotion?.project_ref) {
    errors.push("Production persistence evidence must reference the designated Production Supabase project.");
  }
  if (typeof evidence?.source_git_sha !== "string" || !/^[0-9a-f]{40}$/.test(evidence.source_git_sha)) {
    errors.push("Production persistence evidence requires an exact 40-character source Git SHA.");
  }
  if (!validIsoInstant(evidence?.observed_at_utc)) {
    errors.push("Production persistence evidence requires a canonical UTC observation time.");
  }

  const expectedMigrations = promotion?.migrations?.length;
  if (!Number.isInteger(expectedMigrations) || expectedMigrations < 1 ||
      evidence?.migration_receipts !== expectedMigrations) {
    errors.push("Production persistence evidence migration count must match the reviewed promotion manifest.");
  }
  if (evidence?.last_migration?.name !== promotion?.migrations?.at(-1)?.file?.replace(/\.sql$/, "")) {
    errors.push("Production persistence evidence must identify the final manifest migration.");
  }

  if (!Number.isInteger(evidence?.managed_tables) || evidence.managed_tables < 1) {
    errors.push("Production persistence evidence requires a positive managed table count.");
  }
  if (evidence?.managed_tables_without_rls !== 0) {
    errors.push("Every managed Production table must have RLS enabled.");
  }
  if (!Number.isInteger(evidence?.managed_policies) || evidence.managed_policies < 1) {
    errors.push("Production persistence evidence requires the hosted RLS policy inventory.");
  }
  if (evidence?.auth_users !== 0) {
    errors.push("Schema-only Production persistence acceptance must not create Auth users.");
  }
  if (evidence?.private_browser_table_grants !== 0) {
    errors.push("Private Production tables must have no direct anon/authenticated table grants.");
  }

  const runtime = evidence?.runtime_boundary;
  for (const field of [
    "customer_auth_enabled",
    "protected_auth_acceptance_enabled",
    "supabase_runtime_bound",
    "public_registration_enabled",
    "privileged_supabase_key_bound",
  ]) {
    if (runtime?.[field] !== false) {
      errors.push(`Schema-only Production persistence evidence requires runtime_boundary.${field}=false.`);
    }
  }

  for (const section of ["security", "performance", "health"]) {
    if (evidence?.advisor_summary?.[section]?.verified !== true ||
        evidence?.advisor_summary?.[section]?.warn_or_error !== 0) {
      errors.push(`Production ${section} advisor evidence must be verified with zero warning/error findings.`);
    }
  }
  if (evidence?.advisor_summary?.performance?.unindexed_foreign_keys !== 0) {
    errors.push("Production persistence evidence cannot accept an unindexed foreign key finding.");
  }
  if (evidence?.hosted_backup_restore_verified !== false) {
    errors.push("This persistence evidence must not claim hosted backup/restore acceptance.");
  }

  for (const field of PRODUCTION_PERSISTENCE_READINESS_FIELDS) {
    const check = evidence?.checks?.[field];
    if (!check || typeof check.passed !== "boolean") {
      errors.push(`Production persistence evidence must define boolean checks.${field}.passed.`);
      continue;
    }
    if (check.passed && !validEvidenceRef(check.evidence_ref)) {
      errors.push(`Passing production persistence evidence for ${field} requires a sanitized evidence_ref.`);
    }
    if (readiness?.[field] === true) {
      if (evidence?.status !== "reviewed" || check.passed !== true || !validEvidenceRef(check.evidence_ref)) {
        errors.push(`Readiness ${field}=true requires matching reviewed Production persistence evidence.`);
      }
    }
  }

  if (readiness?.backup_restore_verified === true && evidence?.hosted_backup_restore_verified !== true) {
    errors.push("Hosted backup_restore_verified cannot advance from schema-only persistence evidence.");
  }

  return errors;
}
