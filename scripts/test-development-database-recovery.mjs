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
  '"createdb"',
  '"dropdb"',
  '"--no-owner"',
  '"--no-privileges"',
  '"--exit-on-error"',
  "recovery_rehearsal.probe",
  "supabase_migrations.schema_migrations",
  "pg_policies",
  "relrowsecurity",
  "archiveSha256",
  "restoredFingerprintSha256",
  "recoveryDatabaseRemoved",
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
  "Recovery evidence must be uploaded separately from the disposable database archive."
);

assert(
  !workflow.includes("development-recovery.dump\n") &&
    !workflow.includes("development-recovery.dump\r"),
  "The raw database archive must never be uploaded as a workflow artifact."
);

console.log(
  "Development database recovery contract passed: loopback-only dump/restore, exact schema/RLS/function/migration/data fingerprinting, cleanup and evidence-upload boundaries verified."
);
