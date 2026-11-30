import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const databaseUrl = process.env.NIVEDGE_PRODUCT_REHEARSAL_DB_URL;
const rehearsalDir =
  process.env.PRODUCT_REHEARSAL_DIR || "/tmp/nivedge-product-rehearsal";

assert.ok(databaseUrl, "NIVEDGE_PRODUCT_REHEARSAL_DB_URL is required.");

const parsedUrl = new URL(databaseUrl);
assert.ok(
  parsedUrl.protocol === "postgresql:" || parsedUrl.protocol === "postgres:",
  "Failed-migration recovery requires a PostgreSQL connection URL."
);

function isLoopbackHost(hostname) {
  return (
    hostname === "127.0.0.1" ||
    hostname === "localhost" ||
    hostname === "::1"
  );
}

assert.ok(
  isLoopbackHost(parsedUrl.hostname),
  "Failed-migration recovery is restricted to a loopback PostgreSQL host."
);

const badVersion = "20991201000000";
const badMigrationPath = join(
  rehearsalDir,
  "supabase",
  "migrations",
  `${badVersion}_nivedge_intentional_failure.sql`
);
const evidencePath = join(
  rehearsalDir,
  "failed-migration-recovery-evidence.json"
);

assert.ok(
  badMigrationPath.startsWith(
    join(rehearsalDir, "supabase", "migrations") + "/"
  ),
  "Intentional failure migration must stay inside the disposable rehearsal copy."
);
assert.equal(
  existsSync(badMigrationPath),
  false,
  "Intentional failure migration must not pre-exist."
);

const secrets = [databaseUrl, parsedUrl.password].filter(Boolean);

function redact(value) {
  let text = String(value ?? "");
  for (const secret of secrets) {
    text = text.split(secret).join("[redacted]");
  }
  return text.replace(
    /postgres(?:ql)?:\/\/[^\s]+/gi,
    "[redacted-postgres-url]"
  );
}

function spawn(command, args, options = {}) {
  return spawnSync(command, args, {
    encoding: "utf8",
    cwd: options.cwd,
    env: {
      ...process.env,
      CI: "true",
      PGCONNECT_TIMEOUT: "5",
      ...options.env
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
}

function run(command, args, options = {}) {
  const result = spawn(command, args, options);
  if (result.error) {
    throw new Error(
      `${command} could not start: ${redact(result.error.message)}`
    );
  }
  if (result.status !== 0) {
    const combined = redact(
      `${result.stderr || ""}\n${result.stdout || ""}`
    ).trim();
    throw new Error(
      `${command} failed with exit code ${result.status}${
        combined ? `: ${combined.slice(-1600)}` : ""
      }`
    );
  }
  return (result.stdout || "").trim();
}

function runExpectedFailure(command, args, options = {}) {
  const result = spawn(command, args, options);
  if (result.error) {
    throw new Error(
      `${command} could not start: ${redact(result.error.message)}`
    );
  }
  assert.notEqual(
    result.status,
    0,
    "Intentional migration failure must make the Supabase reset command fail."
  );
  return redact(`${result.stderr || ""}\n${result.stdout || ""}`);
}

function psql(sql) {
  return run("psql", [
    "-X",
    "-qAt",
    "-v",
    "ON_ERROR_STOP=1",
    "--dbname",
    databaseUrl,
    "--command",
    sql
  ]);
}

const applicationCatalogSql = String.raw`
with catalog(line) as (
  select format(
    'table|%s|%s|%s|%s',
    n.nspname,
    c.relname,
    c.relrowsecurity,
    c.relforcerowsecurity
  )
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public','private')
    and c.relkind in ('r','p')

  union all

  select format(
    'column|%s|%s|%s|%s|%s|%s|%s|%s',
    table_schema,
    table_name,
    ordinal_position,
    column_name,
    data_type,
    udt_name,
    is_nullable,
    coalesce(column_default, '')
  )
  from information_schema.columns
  where table_schema in ('public','private')

  union all

  select format(
    'constraint|%s|%s|%s|%s|%s',
    n.nspname,
    c.relname,
    con.conname,
    con.contype,
    pg_get_constraintdef(con.oid, true)
  )
  from pg_constraint con
  join pg_class c on c.oid = con.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public','private')

  union all

  select format(
    'index|%s|%s|%s|%s',
    schemaname,
    tablename,
    indexname,
    indexdef
  )
  from pg_indexes
  where schemaname in ('public','private')

  union all

  select format(
    'function|%s|%s|%s',
    n.nspname,
    format(
      '%I(%s)',
      p.proname,
      pg_get_function_identity_arguments(p.oid)
    ),
    md5(pg_get_functiondef(p.oid))
  )
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public','private')

  union all

  select format(
    'policy|%s|%s|%s|%s|%s|%s|%s|%s',
    schemaname,
    tablename,
    policyname,
    permissive,
    array_to_string(roles, ','),
    cmd,
    coalesce(qual, ''),
    coalesce(with_check, '')
  )
  from pg_policies
  where schemaname in ('public','private')

  union all

  select 'migration|' || version
  from supabase_migrations.schema_migrations
)
select coalesce(
  jsonb_agg(line order by line),
  '[]'::jsonb
)::text
from catalog;
`;

function applicationFingerprint() {
  const catalog = psql(applicationCatalogSql);
  return {
    catalog,
    sha256: createHash("sha256").update(catalog).digest("hex")
  };
}

function badReceiptCount() {
  return psql(
    `select count(*) from supabase_migrations.schema_migrations where version = '${badVersion}';`
  );
}

function failureProbeTable() {
  return psql(
    "select coalesce(to_regclass('public.nivedge_failed_migration_probe')::text, '');"
  );
}

function resetArgs() {
  const help = run(
    "supabase",
    ["db", "reset", "--help"],
    { cwd: rehearsalDir }
  );
  const args = ["db", "reset", "--local"];
  if (help.includes("--no-seed")) args.push("--no-seed");
  return args;
}

run("psql", ["--version"]);
run("supabase", ["--version"]);

const baseline = applicationFingerprint();
const baselineMigrationCount = Number(
  psql("select count(*) from supabase_migrations.schema_migrations;")
);
assert.ok(
  Number.isSafeInteger(baselineMigrationCount) &&
    baselineMigrationCount > 0,
  "Baseline must contain reviewed migration receipts."
);

const intentionalFailureSql = `
create table public.nivedge_failed_migration_probe (
  id integer primary key,
  note text not null
);
insert into public.nivedge_failed_migration_probe(id,note)
values (1, 'must roll back with this migration');
do $nivedge_failure$
begin
  raise exception 'NIVEDGE_INTENTIONAL_MIGRATION_FAILURE';
end
$nivedge_failure$;
`;

let badMigrationPresent = false;

try {
  writeFileSync(
    badMigrationPath,
    intentionalFailureSql,
    { encoding: "utf8", mode: 0o600 }
  );
  badMigrationPresent = true;

  const failureOutput = runExpectedFailure(
    "supabase",
    resetArgs(),
    { cwd: rehearsalDir }
  );
  assert.match(
    failureOutput,
    /NIVEDGE_INTENTIONAL_MIGRATION_FAILURE/,
    "Failed reset must be attributable to the intentional rehearsal migration."
  );

  assert.equal(
    badReceiptCount(),
    "0",
    "Failed migration version must not receive a migration receipt."
  );
  assert.equal(
    failureProbeTable(),
    "",
    "DDL from the failed migration must roll back atomically."
  );

  const afterFailure = applicationFingerprint();
  assert.equal(
    afterFailure.sha256,
    baseline.sha256,
    "Application schema must remain at the last reviewed migration state after the failed migration."
  );
  assert.equal(
    Number(
      psql(
        "select count(*) from supabase_migrations.schema_migrations;"
      )
    ),
    baselineMigrationCount,
    "Reviewed migration receipt count must remain unchanged after the failed migration."
  );

  rmSync(badMigrationPath, { force: true });
  badMigrationPresent = false;

  run("supabase", resetArgs(), { cwd: rehearsalDir });

  const recovered = applicationFingerprint();
  assert.equal(
    recovered.sha256,
    baseline.sha256,
    "Recovery reset with only reviewed migrations must restore the exact application catalog fingerprint."
  );
  assert.equal(
    badReceiptCount(),
    "0",
    "Intentional failed migration receipt must remain absent after recovery."
  );
  assert.equal(
    failureProbeTable(),
    "",
    "Intentional failed migration objects must remain absent after recovery."
  );

  const evidence = {
    version: 1,
    scope: "local-disposable-failed-migration-rehearsal",
    sourceHost: "loopback",
    intentionalMigrationVersion: badVersion,
    baselineMigrationCount,
    baselineApplicationSha256: baseline.sha256,
    recoveredApplicationSha256: recovered.sha256,
    assertions: {
      intentionalMigrationFailed: true,
      failureWasAttributedToExpectedMarker: true,
      failedMigrationReceiptAbsent: true,
      failedMigrationDdlRolledBack: true,
      lastReviewedSchemaPreservedAfterFailure: true,
      reviewedMigrationReceiptCountPreserved: true,
      cleanResetRecoveredExactApplicationSchema: true,
      failedMigrationObjectsAbsentAfterRecovery: true
    }
  };

  writeFileSync(
    evidencePath,
    JSON.stringify(evidence, null, 2) + "\n",
    { encoding: "utf8", mode: 0o600 }
  );

  console.log(
    `Failed-migration recovery rehearsal passed: intentional migration ${badVersion} failed without a receipt or partial DDL; ${baselineMigrationCount} reviewed migration receipts remained authoritative and a clean reset restored the exact application fingerprint.`
  );
} finally {
  if (badMigrationPresent) {
    rmSync(badMigrationPath, { force: true });
  }
}
