import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const rehearsal = readFileSync(
  "scripts/product-rehearsal/test-failed-migration-recovery.mjs",
  "utf8"
);
const workflow = readFileSync(
  ".github/workflows/product-rehearsal.yml",
  "utf8"
);

for (const required of [
  "isLoopbackHost(parsedUrl.hostname)",
  "20991201000000",
  "NIVEDGE_INTENTIONAL_MIGRATION_FAILURE",
  "supabase_migrations.schema_migrations",
  "nivedge_failed_migration_probe",
  "runExpectedFailure",
  '"db", "reset", "--local"',
  "badReceiptCount",
  "failureProbeTable",
  "applicationFingerprint",
  "lastReviewedSchemaPreservedAfterFailure",
  "cleanResetRecoveredExactApplicationSchema",
  "finally"
]) {
  assert(
    rehearsal.includes(required),
    `Failed-migration recovery rehearsal is missing: ${required}`
  );
}

assert(
  rehearsal.includes('hostname === "127.0.0.1"') &&
    rehearsal.includes('hostname === "localhost"') &&
    rehearsal.includes('hostname === "::1"'),
  "Failed-migration rehearsal must remain loopback-only."
);

assert(
  rehearsal.includes('join(rehearsalDir, "supabase", "migrations"') &&
    rehearsal.includes("writeFileSync(") &&
    rehearsal.includes("rmSync(badMigrationPath"),
  "Intentional failure migration must be created only inside the disposable migration copy and removed afterward."
);

for (const forbidden of [
  "pnnnujpxugsuiqmcatcz",
  "cnpsvfpcxbrygynihlxs",
  ".supabase.co",
  "production database",
  "SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE_URL",
  "https://",
  "fetch("
]) {
  assert(
    !rehearsal.includes(forbidden),
    `Failed-migration rehearsal must not depend on hosted/production resources: ${forbidden}`
  );
}

assert(
  workflow.includes("Rehearse intentional failed migration recovery") &&
    workflow.includes(
      "node scripts/product-rehearsal/test-failed-migration-recovery.mjs"
    ),
  "Product rehearsal must execute the failed-migration recovery drill."
);

const databaseRecoveryIndex = workflow.indexOf(
  "Rehearse disposable database backup and restore"
);
const failedMigrationIndex = workflow.indexOf(
  "Rehearse intentional failed migration recovery"
);
const browserIndex = workflow.indexOf(
  "Run actual Auth and browser journeys on loopback"
);

assert(
  databaseRecoveryIndex >= 0 &&
    failedMigrationIndex > databaseRecoveryIndex &&
    browserIndex > failedMigrationIndex,
  "Failed-migration recovery must run after database recovery and before product fixtures/browser journeys."
);

assert(
  workflow.includes("nivedge-failed-migration-recovery-evidence") &&
    workflow.includes("failed-migration-recovery-evidence.json"),
  "Failed-migration recovery must upload only a small evidence record."
);

console.log(
  "Failed-migration recovery contract passed: loopback-only intentional failure, receipt/DDL rollback assertions, clean reviewed-migration recovery and workflow ordering verified."
);
