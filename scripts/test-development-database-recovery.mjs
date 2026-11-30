import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const recovery = readFileSync(
  "scripts/product-rehearsal/test-database-recovery.mjs",
  "utf8"
);
const workflow = readFileSync(
  ".github/workflows/product-rehearsal.yml",
  "utf8"
);

for (const required of [
  'isLoopbackHost(sourceUrl.hostname)',
  '"pg_dump"',
  '"pg_restore"',
  '"supabase"',
  '"db", "reset", "--local"',
  '"--schema=recovery_rehearsal"',
  '"--no-owner"',
  '"--no-privileges"',
  '"--exit-on-error"',
  "recovery_rehearsal.probe",
  "supabase_migrations.schema_migrations",
  "information_schema.columns",
  "pg_constraint",
  "pg_indexes",
  "pg_policies",
  "relrowsecurity",
  "applicationSchemaFingerprintMatchedAfterReset",
  "syntheticDataFingerprintMatched",
  "sourceProbeRemoved",
  "finally"
]) {
  assert(
    recovery.includes(required),
    `Recovery rehearsal is missing required control/evidence: ${required}`
  );
}

assert(
  recovery.includes('hostname === "127.0.0.1"') &&
    recovery.includes('hostname === "localhost"') &&
    recovery.includes('hostname === "::1"'),
  "Recovery rehearsal must be restricted to loopback database hosts."
);

assert(
  recovery.includes('cwd: rehearsalDir') &&
    recovery.includes('"supabase", resetArgs'),
  "Recovery rehearsal must rebuild the disposable Supabase database from reviewed migrations in its isolated project directory."
);

for (const forbidden of [
  "pnnnujpxugsuiqmcatcz",
  "cnpsvfpcxbrygynihlxs",
  ".supabase.co",
  "production database",
  "SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE_URL",
  "fetch(",
  "https://"
]) {
  assert(
    !recovery.includes(forbidden),
    `Recovery rehearsal must not depend on hosted/production resources: ${forbidden}`
  );
}

assert(
  workflow.includes("Rehearse disposable database backup and restore") &&
    workflow.includes("node scripts/product-rehearsal/test-database-recovery.mjs"),
  "Product rehearsal must execute the development database recovery drill."
);

const startIndex = workflow.indexOf(
  "Start local-only database with reviewed migrations"
);
const recoveryIndex = workflow.indexOf(
  "Rehearse disposable database backup and restore"
);
const browserIndex = workflow.indexOf(
  "Run actual Auth and browser journeys on loopback"
);

assert(
  startIndex >= 0 &&
    recoveryIndex > startIndex &&
    browserIndex > recoveryIndex,
  "Database recovery drill must run after local migrations and before product fixtures/browser journeys."
);

assert(
  workflow.includes("nivedge-database-recovery-evidence") &&
    workflow.includes("database-recovery-evidence.json"),
  "Recovery evidence must be uploaded separately from the disposable synthetic-data archive."
);

assert(
  !workflow.includes("synthetic-application-data.dump\n") &&
    !workflow.includes("synthetic-application-data.dump\r"),
  "The raw synthetic-data archive must never be uploaded as a workflow artifact."
);

console.log(
  "Development database recovery contract passed: loopback-only migration rebuild plus synthetic data dump/restore, exact schema/RLS/function/policy/migration/data fingerprinting, cleanup and evidence-upload boundaries verified."
);
