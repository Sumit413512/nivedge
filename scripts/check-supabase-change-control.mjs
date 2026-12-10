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
    const paper = existsSync("supabase/development-paper-promotion.json") ? JSON.parse(read("supabase/development-paper-promotion.json")) : null;
    const expert = existsSync("supabase/development-expert-promotion.json") ? JSON.parse(read("supabase/development-expert-promotion.json")) : null;
    const publication = existsSync("supabase/development-opportunity-promotion.json") ? JSON.parse(read("supabase/development-opportunity-promotion.json")) : null;
    const bridge = existsSync("supabase/development-publication-paper-promotion.json") ? JSON.parse(read("supabase/development-publication-paper-promotion.json")) : null;
    const paperFiles = ["20261020073838_development_paper_storage.sql", "20261020074825_development_paper_input_hardening.sql", "20261020082932_development_paper_access_hardening.sql", "20261020124737_development_paper_history.sql", "20261020181504_development_paper_positions.sql", "20261021093443_development_paper_portfolio.sql", "20261021115617_development_paper_automatic_exits.sql"];
    if (paper) {
      assert.equal(paper.project_ref, promotion.project_ref);
      assert.equal(paper.production_approved, false);
      assert.deepEqual(paper.migrations.map(m => m.file), paperFiles);
      for (const item of paper.migrations) assert.equal(hash(read(join(migrationsDir, item.file))), item.sha256_lf, "Reviewed development paper migration drift");
      assert.equal(paper.m001_types_archive, "supabase/types/m001.database.types.ts");
      assert.equal(hash(read(paper.m001_types_archive)), promotion.types_sha256_lf, "Archived M001 types drift");
      const monitoring = existsSync("supabase/development-market-monitoring-promotion.json") ? JSON.parse(read("supabase/development-market-monitoring-promotion.json")) : null;
      assert.equal(hash(read("src/lib/supabase/database.types.ts")), monitoring?.types_sha256_lf ?? bridge?.types_sha256_lf ?? publication?.types_sha256_lf ?? expert?.types_sha256_lf ?? paper.types_sha256_lf, "Current database types drift");
      assert.equal(paper.database_assertions_passed, 48);
    }
    if (expert) {
      assert.ok(paper, "Expert onboarding requires the prior development migrations");
      assert.equal(expert.project_ref, promotion.project_ref);
      assert.equal(expert.production_approved, false);
      assert.equal(expert.migration, "20261120120509_development_expert_onboarding.sql");
      assert.equal(hash(read(join(migrationsDir, expert.migration))), expert.migration_sha256_lf, "Reviewed expert migration drift");
    }
    if (publication) {
      assert.ok(expert, "Opportunity publishing requires the expert onboarding migration");
      assert.equal(publication.project_ref, promotion.project_ref);
      assert.equal(publication.production_approved, false);
      assert.equal(publication.migration, "20261122060825_development_opportunity_publication.sql");
      assert.equal(hash(read(join(migrationsDir, publication.migration))), publication.migration_sha256_lf, "Reviewed publication migration drift");
    }
    if (bridge) {
      assert.ok(publication, "Paper follow requires reviewed opportunity publication");
      assert.equal(bridge.project_ref, promotion.project_ref);
      assert.equal(bridge.production_approved, false);
      assert.equal(bridge.migration, "20261122063317_development_publication_paper_follow.sql");
      assert.equal(hash(read(join(migrationsDir, bridge.migration))), bridge.migration_sha256_lf, "Reviewed paper follow migration drift");
    }
    const broker = existsSync("supabase/development-broker-promotion.json") ? JSON.parse(read("supabase/development-broker-promotion.json")) : null;
    if (broker) {
      assert.ok(bridge, "Broker storage requires reviewed publication/paper migrations");
      assert.equal(broker.project_ref, promotion.project_ref);
      assert.equal(broker.production_approved, false);
      assert.equal(broker.runtime_grants, false);
      assert.equal(broker.provider_access, false);
      assert.equal(broker.migration, "20261125082233_development_broker_storage.sql");
      assert.equal(broker.migration_sha256_lf, "46a56c403a20e3122509f71fe550aaf5cf8bbc0a42b3ed9b79611f2a5f299333");
      assert.equal(hash(read(join(migrationsDir, broker.migration))), broker.migration_sha256_lf, "Approved private broker storage migration drift");
      assert.equal(hash(read(broker.source)), broker.migration_sha256_lf, "Reviewed broker storage source drift");
      assert.deepEqual(broker.rollback_and_post_promotion_rehearsal,{authorization_state:16,encrypted_credential_lifecycle:24,revision_bound_capture:13,connection_scope:7});
    }
    const runtime = existsSync("supabase/development-broker-runtime-promotion.json") ? JSON.parse(read("supabase/development-broker-runtime-promotion.json")) : null;
    if (runtime) {
      assert.ok(broker, "Runtime requires approved broker storage");
      assert.equal(runtime.project_ref,promotion.project_ref);
      assert.equal(runtime.production_approved,false);
      assert.equal(runtime.runtime_login_enabled,false);
      assert.equal(runtime.provider_access,false);
      assert.equal(runtime.server_jwt_verification_required,true);
      assert.equal(runtime.definer_owner,"postgres");
      assert.equal(runtime.definer_owner_bypassrls,true);
      assert.equal(runtime.rollback_assertions,26);
      assert.equal(runtime.migration,"20261125121813_development_restricted_broker_runtime.sql");
      assert.equal(runtime.migration_sha256_lf,"0cc7bc898fabd6d558d284fd8919ec0feedc8a1e40ab21d62469fef3eeea73a9");
      assert.equal(hash(read(join(migrationsDir,runtime.migration))),runtime.migration_sha256_lf,"Reviewed restricted runtime migration drift");
      assert.equal(runtime.amr_freshness.migration,"20261125122032_development_broker_runtime_amr_freshness.sql");
      assert.equal(runtime.amr_freshness.sha256_lf,"284709a9f2aa849a62e369f90a82e6622c462c01d47c143794af96070af810ae");
      assert.equal(runtime.amr_freshness.assertions,29);
      assert.equal(hash(read(join(migrationsDir,runtime.amr_freshness.migration))),runtime.amr_freshness.sha256_lf);
      assert.equal(hash(read(runtime.amr_freshness.source)),runtime.amr_freshness.sha256_lf);
      const draft=read(runtime.draft);
      assert.equal(read(join(migrationsDir,runtime.migration)).slice(read(join(migrationsDir,runtime.migration)).indexOf("begin;")),draft.slice(draft.indexOf("begin;")).replace(/rollback;\s*$/,"commit;\n"));
    }
    const maintenance = existsSync("supabase/development-broker-maintenance-promotion.json") ? JSON.parse(read("supabase/development-broker-maintenance-promotion.json")) : null;
    if (maintenance) {
      assert.ok(runtime,"Maintenance requires approved restricted runtime");
      assert.equal(maintenance.project_ref,promotion.project_ref);
      assert.equal(maintenance.production_approved,false);
      assert.equal(maintenance.scheduled,false);
      assert.equal(maintenance.runtime_grants,false);
      assert.equal(maintenance.rollback_assertions,17);
      assert.equal(maintenance.migration,"20261125133701_development_broker_expiry_maintenance.sql");
      assert.equal(maintenance.migration_sha256_lf,"efc46b2047fa6971075ce8e9c433d15ace779638f249d460de6d0b2e6441fde2");
      const sql=read(join(migrationsDir,maintenance.migration)),draft=read(maintenance.draft);
      assert.equal(hash(sql),maintenance.migration_sha256_lf);
      assert.equal(sql.slice(sql.indexOf("begin;")),draft.slice(draft.indexOf("begin;")).replace(/rollback;\s*$/,"commit;\n"));
    }
    const monitoring = existsSync("supabase/development-market-monitoring-promotion.json") ? JSON.parse(read("supabase/development-market-monitoring-promotion.json")) : null;
    if (monitoring) {
      assert.ok(bridge, "Market monitoring requires the reviewed customer identity foundation");
      assert.equal(monitoring.project_ref,promotion.project_ref);
      assert.equal(monitoring.production_approved,false);
      assert.equal(monitoring.background_evaluation_enabled,false);
      assert.equal(monitoring.notification_delivery_enabled,false);
      assert.equal(monitoring.database_assertions,22);
      assert.equal(monitoring.migration,"20261203194456_durable_market_monitoring.sql");
      const sql=read(join(migrationsDir,monitoring.migration)),draft=read(monitoring.draft);
      assert.equal(hash(sql),monitoring.migration_sha256_lf);
      assert.equal(hash(read("src/lib/supabase/database.types.ts")),monitoring.types_sha256_lf);
      assert.equal(sql.slice(sql.indexOf("begin;")),draft.slice(draft.indexOf("begin;")).replace(/rollback;\s*$/,"commit;\n"));
    }
    const production = existsSync("supabase/production-persistence-promotion.json") ? JSON.parse(read("supabase/production-persistence-promotion.json")) : null;
    const productionFiles = production?.migrations?.map((item) => item.file) ?? [];
    const approved = [...new Set([...receipts.map((r) => `${r.version}_${r.name}.sql`), promotion.migration, ...(paper ? paperFiles : []), ...(expert ? [expert.migration] : []), ...(publication ? [publication.migration] : []), ...(bridge ? [bridge.migration] : []), ...(broker ? [broker.migration] : []), ...(runtime ? [runtime.migration,runtime.amr_freshness.migration] : []), ...(maintenance ? [maintenance.migration] : []), ...(monitoring ? [monitoring.migration] : []), ...productionFiles])];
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
    if (!paper) assert.equal(hash(read("src/lib/supabase/database.types.ts")), promotion.types_sha256_lf);
    assert.equal(promotion.database_cases_passed, 39);
    assert.equal(promotion.database_assertions_passed, 66);
  }
}

console.log(`Supabase change control verified: ${drafts.length} archived draft(s); only exact reviewed development promotion/history markers permitted. Production remains gated.`);
