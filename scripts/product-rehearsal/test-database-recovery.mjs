import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const sourceUrlRaw = process.env.NIVEDGE_PRODUCT_REHEARSAL_DB_URL;
const rehearsalDir = process.env.PRODUCT_REHEARSAL_DIR || "/tmp/nivedge-product-rehearsal";

assert.ok(sourceUrlRaw, "NIVEDGE_PRODUCT_REHEARSAL_DB_URL is required.");

const sourceUrl = new URL(sourceUrlRaw);
assert.ok(
  sourceUrl.protocol === "postgresql:" || sourceUrl.protocol === "postgres:",
  "Recovery rehearsal requires a PostgreSQL connection URL."
);

function isLoopbackHost(hostname) {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1";
}

assert.ok(
  isLoopbackHost(sourceUrl.hostname),
  "Recovery rehearsal is restricted to a loopback PostgreSQL host."
);

const sourceDatabase = decodeURIComponent(sourceUrl.pathname.replace(/^\//, ""));
assert.ok(sourceDatabase, "Recovery rehearsal source database name is required.");

const recoveryDatabase = `nivedge_recovery_rehearsal_${process.pid}`;
assert.match(recoveryDatabase, /^[a-z0-9_]+$/);

const recoveryUrl = new URL(sourceUrl.toString());
recoveryUrl.pathname = `/${recoveryDatabase}`;

const workDir = join(rehearsalDir, "database-recovery");
const archivePath = join(workDir, "development-recovery.dump");
const evidencePath = join(rehearsalDir, "database-recovery-evidence.json");
mkdirSync(workDir, { recursive: true });

const secrets = [
  sourceUrlRaw,
  recoveryUrl.toString(),
  sourceUrl.password,
  recoveryUrl.password
].filter(Boolean);

function redact(value) {
  let text = String(value ?? "");
  for (const secret of secrets) {
    text = text.split(secret).join("[redacted]");
  }
  return text.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[redacted-postgres-url]");
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    env: {
      ...process.env,
      PGCONNECT_TIMEOUT: "5",
      ...options.env
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  if (result.error) {
    throw new Error(`${command} could not start: ${redact(result.error.message)}`);
  }
  if (result.status !== 0) {
    const detail = redact((result.stderr || result.stdout || "").trim()).slice(-1500);
    throw new Error(
      `${command} failed with exit code ${result.status}${detail ? `: ${detail}` : ""}`
    );
  }
  return (result.stdout || "").trim();
}

function psql(databaseUrl, sql) {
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

for (const command of ["psql", "pg_dump", "pg_restore", "createdb", "dropdb"]) {
  run(command, ["--version"]);
}

const probeSql = String.raw`
drop schema if exists recovery_rehearsal cascade;
create schema recovery_rehearsal;
create table recovery_rehearsal.probe (
  id integer primary key,
  payload jsonb not null,
  created_at timestamptz not null,
  constraint recovery_probe_payload_object check (jsonb_typeof(payload) = 'object')
);
insert into recovery_rehearsal.probe(id,payload,created_at) values
  (1, '{"kind":"paper","state":"draft","quantity":2}'::jsonb, '2026-12-01T00:00:00Z'),
  (2, '{"kind":"evidence","state":"verified","revision":7}'::jsonb, '2026-12-01T00:01:00Z'),
  (3, '{"kind":"broker","state":"disabled","revision":3}'::jsonb, '2026-12-01T00:02:00Z');
`;

const fingerprintSql = String.raw`
with
product_tables as (
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'schema', n.nspname,
        'name', c.relname,
        'kind', c.relkind,
        'rls', c.relrowsecurity,
        'force_rls', c.relforcerowsecurity
      )
      order by n.nspname, c.relname
    ),
    '[]'::jsonb
  ) as items
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public','private','recovery_rehearsal')
    and c.relkind in ('r','p')
),
product_functions as (
  select coalesce(
    jsonb_agg(
      format(
        '%I.%I(%s)',
        n.nspname,
        p.proname,
        pg_get_function_identity_arguments(p.oid)
      )
      order by n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)
    ),
    '[]'::jsonb
  ) as items
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public','private')
),
product_policies as (
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'schema', schemaname,
        'table', tablename,
        'name', policyname,
        'permissive', permissive,
        'roles', roles,
        'command', cmd,
        'using', qual,
        'check', with_check
      )
      order by schemaname, tablename, policyname
    ),
    '[]'::jsonb
  ) as items
  from pg_policies
  where schemaname in ('public','private')
),
migration_versions as (
  select coalesce(
    jsonb_agg(version order by version),
    '[]'::jsonb
  ) as items
  from supabase_migrations.schema_migrations
),
probe_state as (
  select
    count(*)::integer as row_count,
    md5(
      coalesce(
        string_agg(
          id::text || '|' || payload::text || '|' ||
          extract(epoch from created_at)::bigint::text,
          E'\\n'
          order by id
        ),
        ''
      )
    ) as digest
  from recovery_rehearsal.probe
)
select jsonb_build_object(
  'tables', (select items from product_tables),
  'functions', (select items from product_functions),
  'policies', (select items from product_policies),
  'migrations', (select items from migration_versions),
  'probe_rows', (select row_count from probe_state),
  'probe_digest', (select digest from probe_state)
)::text;
`;

let probeCreated = false;
let recoveryCreated = false;

function removeProbe() {
  psql(sourceUrlRaw, "drop schema if exists recovery_rehearsal cascade;");
  probeCreated = false;
}

function removeRecoveryDatabase() {
  run("dropdb", [
    "--if-exists",
    "--force",
    "--maintenance-db",
    sourceUrlRaw,
    recoveryDatabase
  ]);
  recoveryCreated = false;
}

try {
  psql(sourceUrlRaw, probeSql);
  probeCreated = true;

  const sourceFingerprintRaw = psql(sourceUrlRaw, fingerprintSql);
  const sourceFingerprint = JSON.parse(sourceFingerprintRaw);
  assert.equal(sourceFingerprint.probe_rows, 3, "Source recovery probe must contain three synthetic rows.");

  run("pg_dump", [
    "--format=custom",
    "--compress=6",
    "--no-owner",
    "--no-privileges",
    "--file",
    archivePath,
    sourceUrlRaw
  ]);

  const archiveBytes = statSync(archivePath).size;
  assert.ok(archiveBytes > 4096, "Recovery archive is unexpectedly small.");
  const archiveSha256 = createHash("sha256")
    .update(readFileSync(archivePath))
    .digest("hex");

  run("createdb", [
    "--maintenance-db",
    sourceUrlRaw,
    recoveryDatabase
  ]);
  recoveryCreated = true;

  run("pg_restore", [
    "--exit-on-error",
    "--no-owner",
    "--no-privileges",
    "--dbname",
    recoveryUrl.toString(),
    archivePath
  ]);

  const restoredFingerprintRaw = psql(recoveryUrl.toString(), fingerprintSql);
  const restoredFingerprint = JSON.parse(restoredFingerprintRaw);

  assert.deepEqual(
    restoredFingerprint,
    sourceFingerprint,
    "Restored database fingerprint must exactly match the disposable source fingerprint."
  );

  removeRecoveryDatabase();
  removeProbe();

  const recoveryStillExists = psql(
    sourceUrlRaw,
    `select count(*) from pg_database where datname = '${recoveryDatabase}';`
  );
  assert.equal(recoveryStillExists, "0", "Recovery database cleanup must be verified.");

  const probeStillExists = psql(
    sourceUrlRaw,
    "select count(*) from pg_namespace where nspname = 'recovery_rehearsal';"
  );
  assert.equal(probeStillExists, "0", "Source recovery probe cleanup must be verified.");

  const fingerprintSha256 = createHash("sha256")
    .update(sourceFingerprintRaw)
    .digest("hex");

  const evidence = {
    version: 1,
    scope: "local-disposable-development-rehearsal",
    sourceHost: "loopback",
    sourceDatabase,
    archive: {
      bytes: archiveBytes,
      sha256: archiveSha256
    },
    restoredFingerprintSha256: fingerprintSha256,
    inventory: {
      tables: sourceFingerprint.tables.length,
      functions: sourceFingerprint.functions.length,
      policies: sourceFingerprint.policies.length,
      migrations: sourceFingerprint.migrations.length,
      syntheticProbeRows: sourceFingerprint.probe_rows
    },
    assertions: {
      fullDatabaseArchiveCreated: true,
      restoreIntoSeparateDatabaseCompleted: true,
      schemaRlsFunctionMigrationFingerprintMatched: true,
      syntheticDataDigestMatched: true,
      recoveryDatabaseRemoved: true,
      sourceProbeRemoved: true
    }
  };

  writeFileSync(evidencePath, JSON.stringify(evidence, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600
  });

  console.log(
    `Development database recovery rehearsal passed: ${evidence.inventory.tables} tables, ${evidence.inventory.functions} functions, ${evidence.inventory.policies} policies, ${evidence.inventory.migrations} migrations and ${evidence.inventory.syntheticProbeRows} synthetic rows restored with an exact fingerprint match; disposable recovery state was removed.`
  );
} finally {
  if (recoveryCreated) {
    try {
      removeRecoveryDatabase();
    } catch {
      // Best-effort cleanup; the primary test failure remains authoritative.
    }
  }
  if (probeCreated) {
    try {
      removeProbe();
    } catch {
      // Best-effort cleanup; the primary test failure remains authoritative.
    }
  }
  rmSync(workDir, { recursive: true, force: true });
}
