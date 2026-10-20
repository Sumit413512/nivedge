import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const draftsDir = "supabase/drafts";
const migrationsDir = "supabase/migrations";

if (!existsSync(draftsDir)) {
  console.error("supabase/drafts must exist while database design is in source-review state.");
  process.exit(1);
}

const drafts = readdirSync(draftsDir).filter((name) => name.endsWith(".sql"));
if (drafts.length === 0) {
  console.error("Expected at least one reviewed Supabase SQL draft.");
  process.exit(1);
}

for (const file of drafts) {
  const content = readFileSync(join(draftsDir, file), "utf8");
  const header = content.slice(0, 700);
  if (!header.includes("DRAFT SQL") || !header.includes("NOT AN EXECUTABLE MIGRATION")) {
    console.error(`${file} is missing the mandatory non-executable draft header.`);
    process.exit(1);
  }
}

if (existsSync(migrationsDir)) {
  const executableSql = readdirSync(migrationsDir).filter((name) => name.endsWith(".sql"));
  if (executableSql.length > 0 || existsSync("supabase/m001-promotion.json")) {
    // The user authorized this exact development promotion after the recorded rehearsal.
    // Preserve fail-closed behavior for every additional or modified migration.
    const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
    const hash = (value) => createHash("sha256").update(value).digest("hex");
    const promotion = JSON.parse(read("supabase/m001-promotion.json"));
    const evidence = JSON.parse(read("supabase/tests/m001_rehearsal_evidence.json"));
    assert.equal(promotion.project_ref, "pnnnujpxugsuiqmcatcz");
    assert.equal(promotion.production_approved, false);
    assert.equal(promotion.migration, "20261019185554_core_identity_compliance.sql");
    const receipts = evidence.development_migration_receipts;
    const approved = [...receipts.map((r) => `${r.version}_${r.name}.sql`), promotion.migration];
    assert.deepEqual(executableSql.sort(), approved.sort(), "Unreviewed or missing migration");
    for (const receipt of receipts) {
      const sql = read(join(migrationsDir, `${receipt.version}_${receipt.name}.sql`));
      assert.ok(sql.split("\n").every((line) => !line.trim() || line.trim().startsWith("--")), "History markers must contain no executable SQL");
      assert.ok(sql.includes(receipt.name) && sql.includes("Baseline marker only"));
    }
    const migration = read(join(migrationsDir, promotion.migration));
    const draft = read(join(draftsDir, "001_core_identity_compliance.sql"));
    const body = (sql) => sql.slice(sql.indexOf("begin;")).trim();
    assert.equal(body(migration), body(draft), "Promoted transaction must equal the rehearsed draft");
    assert.equal(hash(migration), promotion.migration_sha256_lf);
    assert.equal(hash(read("src/lib/supabase/database.types.ts")), promotion.types_sha256_lf);
    assert.equal(promotion.database_cases_passed, 39);
    assert.equal(promotion.database_assertions_passed, 66);
  }
}

console.log(`Supabase change control verified: ${drafts.length} archived draft(s); only exact reviewed development promotion/history markers permitted. Production remains gated.`);
