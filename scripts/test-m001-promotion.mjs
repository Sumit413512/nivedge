import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";

const temp = mkdtempSync(join(tmpdir(), "nivedge-m001-promotion-"));
const migration = "supabase/migrations/20261019185554_core_identity_compliance.sql";
const receipt = "supabase/migrations/20261019180658_m001_rehearsal_cycle_1_setup.sql";
const files = ["scripts/check-supabase-change-control.mjs", "supabase/m001-promotion.json", "supabase/tests/m001_rehearsal_evidence.json", "supabase/drafts/001_core_identity_compliance.sql", "src/lib/supabase/database.types.ts", ...readdirSync("supabase/migrations").filter((p) => p.endsWith(".sql")).map((p) => `supabase/migrations/${p}`)];
files.push("supabase/development-paper-promotion.json", "supabase/types/m001.database.types.ts", "supabase/development-expert-promotion.json", "supabase/development-opportunity-promotion.json", "supabase/development-publication-paper-promotion.json", "supabase/production-persistence-promotion.json");
const brokerMigration = "supabase/migrations/20261125082233_development_broker_storage.sql";
const brokerManifest = "supabase/development-broker-promotion.json";
const brokerSource = "supabase/reviewed/development_broker_storage.sql";
files.push(brokerManifest, brokerSource);
const runtimeManifest="supabase/development-broker-runtime-promotion.json";
const runtimeDraft="supabase/drafts/011_restricted_broker_runtime.sql";
const runtimeMigration="supabase/migrations/20261125121813_development_restricted_broker_runtime.sql";
const amrMigration="supabase/migrations/20261125122032_development_broker_runtime_amr_freshness.sql";
const amrSource="supabase/reviewed/development_broker_runtime_amr_freshness.sql";
files.push(runtimeManifest,runtimeDraft,amrSource);
const maintenanceManifest="supabase/development-broker-maintenance-promotion.json";
const maintenanceDraft="supabase/drafts/013_broker_expiry_maintenance.sql";
const maintenanceMigration="supabase/migrations/20261125133701_development_broker_expiry_maintenance.sql";
files.push(maintenanceManifest,maintenanceDraft);
const monitoringManifest="supabase/development-market-monitoring-promotion.json";
const monitoringDraft="supabase/drafts/029_durable_watchlists_and_price_alerts.sql";
const monitoringMigration="supabase/migrations/20261203194456_durable_market_monitoring.sql";
files.push(monitoringManifest,monitoringDraft);
const originals = new Map(files.map((p) => [p, readFileSync(p, "utf8")]));
function reset() {
  for (const [path, text] of originals) {
    mkdirSync(dirname(join(temp, path)), { recursive: true });
    writeFileSync(join(temp, path), text);
  }
}
function check() {
  const result = spawnSync(process.execPath, ["scripts/check-supabase-change-control.mjs"], { cwd: temp, encoding: "utf8", timeout: 10000, windowsHide: true });
  if (result.error) throw result.error;
  return result;
}
try {
  reset();
  const baseline = check();
  assert.equal(baseline.status, 0, "reviewed promotion must pass: " + baseline.stderr);
  for (const [path, text] of [
    ["supabase/development-expert-promotion.json", originals.get("supabase/development-expert-promotion.json").replace('"production_approved": false', '"production_approved": true')],
    ["supabase/development-opportunity-promotion.json", originals.get("supabase/development-opportunity-promotion.json").replace('"production_approved": false', '"production_approved": true')],
    ["supabase/development-publication-paper-promotion.json", originals.get("supabase/development-publication-paper-promotion.json").replace('"production_approved": false', '"production_approved": true')],
    [maintenanceManifest, originals.get(maintenanceManifest).replace('"scheduled": false','"scheduled": true')],
    [maintenanceManifest, originals.get(maintenanceManifest).replace('"runtime_grants": false','"runtime_grants": true')],
    [maintenanceMigration, originals.get(maintenanceMigration)+"select 1;\n"],
    [maintenanceDraft, originals.get(maintenanceDraft)+"select 1;\n"],
    [monitoringManifest, originals.get(monitoringManifest).replace('"production_approved": false','"production_approved": true')],
    [monitoringManifest, originals.get(monitoringManifest).replace('"background_evaluation_enabled": false','"background_evaluation_enabled": true')],
    [monitoringManifest, originals.get(monitoringManifest).replace('"notification_delivery_enabled": false','"notification_delivery_enabled": true')],
    [monitoringMigration, originals.get(monitoringMigration)+"select 1;\n"],
    [monitoringDraft, originals.get(monitoringDraft)+"select 1;\n"],
    [runtimeManifest, originals.get(runtimeManifest).replace('"runtime_login_enabled": false','"runtime_login_enabled": true')],
    [runtimeManifest, originals.get(runtimeManifest).replace('"server_jwt_verification_required": true','"server_jwt_verification_required": false')],
    [runtimeMigration, originals.get(runtimeMigration)+"select 1;\n"],
    [amrMigration, originals.get(amrMigration)+"select 1;\n"],
    [amrSource, originals.get(amrSource)+"select 1;\n"],
    [runtimeDraft, originals.get(runtimeDraft).replace('nologin','login')],
    [brokerManifest, originals.get(brokerManifest).replace('"production_approved": false', '"production_approved": true')],
    [brokerManifest, originals.get(brokerManifest).replace('"runtime_grants": false', '"runtime_grants": true')],
    [brokerManifest, originals.get(brokerManifest).replace('"provider_access": false', '"provider_access": true')],
    [brokerMigration, originals.get(brokerMigration) + "select 1;\n"],
    [brokerSource, originals.get(brokerSource) + "select 1;\n"],
    [migration, originals.get(migration) + "\ndrop table public.profiles;\n"],
    [receipt, originals.get(receipt) + "select 1;\n"],
    ["src/lib/supabase/database.types.ts", originals.get("src/lib/supabase/database.types.ts") + "// drift\n"],
    ["supabase/types/m001.database.types.ts", originals.get("supabase/types/m001.database.types.ts") + "// drift\n"],
    ["supabase/migrations/20261020073838_development_paper_storage.sql", originals.get("supabase/migrations/20261020073838_development_paper_storage.sql") + "select 1;\n"],
    ["supabase/migrations/20261020124737_development_paper_history.sql", originals.get("supabase/migrations/20261020124737_development_paper_history.sql") + "select 1;\n"],
    ["supabase/migrations/20261020181504_development_paper_positions.sql", originals.get("supabase/migrations/20261020181504_development_paper_positions.sql") + "select 1;\n"],
    ["supabase/migrations/20261021093443_development_paper_portfolio.sql", originals.get("supabase/migrations/20261021093443_development_paper_portfolio.sql") + "select 1;\n"],
    ["supabase/migrations/20261021115617_development_paper_automatic_exits.sql", originals.get("supabase/migrations/20261021115617_development_paper_automatic_exits.sql") + "select 1;\n"],
    ["supabase/development-paper-promotion.json", originals.get("supabase/development-paper-promotion.json").replace('"production_approved": false', '"production_approved": true')],
    ["supabase/m001-promotion.json", originals.get("supabase/m001-promotion.json").replace('"production_approved": false', '"production_approved": true')]
  ]) {
    reset();
    writeFileSync(join(temp, path), text);
    assert.notEqual(check().status, 0, `must reject drift in ${path}`);
  }
  reset();
  const extra = join(temp, "supabase/migrations/99999999999999_unreviewed.sql");
  writeFileSync(extra, "select 1;\n");
  assert.notEqual(check().status, 0, "unreviewed migration must fail");
  rmSync(extra);
  reset();
  rmSync(join(temp, migration));
  assert.notEqual(check().status, 0, "missing approved migration must fail");
  console.log("M001 promotion guard tests passed: reviewed baseline accepted; SQL/type drift, executable receipts, production approval, extra and missing migrations rejected.");
} finally {
  assert.ok(resolve(temp).startsWith(resolve(tmpdir()) + sep), "cleanup must stay inside the temporary root");
  rmSync(temp, { recursive: true, force: true });
}
