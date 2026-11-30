import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const sourceUrlRaw = process.env.NIVEDGE_PRODUCT_REHEARSAL_DB_URL;
const rehearsalDir =
  process.env.PRODUCT_REHEARSAL_DIR || "/tmp/nivedge-product-rehearsal";

assert.ok(sourceUrlRaw, "NIVEDGE_PRODUCT_REHEARSAL_DB_URL is required.");

const sourceUrl = new URL(sourceUrlRaw);
assert.ok(
  sourceUrl.protocol === "postgresql:" || sourceUrl.protocol === "postgres:",
  "Recovery rehearsal requires a PostgreSQL connection URL."
);

function isLoopbackHost(hostname) {
  return (
    hostname === "127.0.0.1" ||
    hostname === "localhost" ||
    hostname === "::1"
  );
}

assert.ok(
  isLoopbackHost(sourceUrl.hostname),
  "Recovery rehearsal is restricted to a loopback PostgreSQL host."
);

const sourceDatabase = decodeURIComponent(
  sourceUrl.pathname.replace(/^\//, "")
);
assert.ok(
  sourceDatabase,
  "Recovery rehearsal source database name is required."
);

const workDir = join(rehearsalDir, "database-recovery");
const archivePath = join(
  workDir,
  "synthetic-application-data.dump"
);
const evidencePath = join(
  rehearsalDir,
  "database-recovery-evidence.json"
);
mkdirSync(workDir, { recursive: true });

const secrets = [sourceUrlRaw, sourceUrl.password].filter(Boolean);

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

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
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

  if (result.error) {
    throw new Error(
      `${command} could not start: ${redact(
        result.error.message
      )}`
    );
  }
  if (result.status !== 0) {
    const combined = redact(
      `${result.stderr || ""}\n${result.stdout || ""}`
    ).trim();
    const detail =
      combined.length > 2200
        ? `${combined.slice(0, 1000)}\n...\n${combined.slice(-1000)}`
        : combined;
    throw new Error(
      `${command} failed with exit code ${result.status}${
        detail ? `: ${detail}` : ""
      }`
    );
  }
  return (result.stdout || "").trim();
}

function psql(sql) {
  return run("psql", [
    "-X",
    "-qAt",
    "-v",
    "ON_ERROR_STOP=1",
    "--dbname",
    sourceUrlRaw,
    "--command",
    sql
  ]);
}

for (const command of ["psql", "pg_dump", "pg_restore", "supabase"]) {
  run(command, ["--version"]);
}

const probeSql = String.raw`
drop schema if exists recovery_rehearsal cascade;
create schema recovery_rehearsal;
create table recovery_rehearsal.probe (
  id integer primary key,
  payload jsonb not null,
  created_at timestamptz not null,
  constraint recovery_probe_payload_object
    check (jsonb_typeof(payload) = 'object')
);
insert into recovery_rehearsal.probe(id,payload,created_at) values
  (1, '{"kind":"paper","state":"draft","quantity":2}'::jsonb, '2026-12-01T00:00:00Z'),
  (2, '{"kind":"evidence","state":"verified","revision":7}'::jsonb, '2026-12-01T00:01:00Z'),
  (3, '{"kind":"broker","state":"disabled","revision":3}'::jsonb, '2026-12-01T00:02:00Z');
`;

const applicationFingerprintSql = String.raw`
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
  where n.nspname in ('public','private')
    and c.relkind in ('r','p')
),
product_columns as (
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'schema', table_schema,
        'table', table_name,
        'name', column_name,
        'position', ordinal_position,
        'type', data_type,
        'udt', udt_name,
        'nullable', is_nullable,
        'default', column_default
      )
      order by table_schema, table_name, ordinal_position
    ),
    '[]'::jsonb
  ) as items
  from information_schema.columns
  where table_schema in ('public','private')
),
product_constraints as (
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'schema', n.nspname,
        'table', c.relname,
        'name', con.conname,
        'type', con.contype,
        'definition', pg_get_constraintdef(con.oid, true)
      )
      order by n.nspname, c.relname, con.conname
    ),
    '[]'::jsonb
  ) as items
  from pg_constraint con
  join pg_class c on c.oid = con.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public','private')
),
product_indexes as (
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'schema', schemaname,
        'table', tablename,
        'name', indexname,
        'definition', indexdef
      )
      order by schemaname, tablename, indexname
    ),
    '[]'::jsonb
  ) as items
  from pg_indexes
  where schemaname in ('public','private')
),
product_functions as (
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'signature',
        format(
          '%I.%I(%s)',
          n.nspname,
          p.proname,
          pg_get_function_identity_arguments(p.oid)
        ),
        'definition_sha256',
        encode(
          digest(pg_get_functiondef(p.oid), 'sha256'),
          'hex'
        )
      )
      order by
        n.nspname,
        p.proname,
        pg_get_function_identity_arguments(p.oid)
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
)
select jsonb_build_object(
  'tables', (select items from product_tables),
  'columns', (select items from product_columns),
  'constraints', (select items from product_constraints),
  'indexes', (select items from product_indexes),
  'functions', (select items from product_functions),
  'policies', (select items from product_policies),
  'migrations', (select items from migration_versions)
)::text;
`;

const probeFingerprintSql = String.raw`
select jsonb_build_object(
  'rows', count(*)::integer,
  'digest',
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
  )
)::text
from recovery_rehearsal.probe;
`;

let probePresent = false;

function removeProbe() {
  psql("drop schema if exists recovery_rehearsal cascade;");
  probePresent = false;
}

try {
  psql(probeSql);
  probePresent = true;

  const sourceApplicationRaw = psql(
    applicationFingerprintSql
  );
  const sourceApplication = JSON.parse(
    sourceApplicationRaw
  );
  const sourceProbeRaw = psql(probeFingerprintSql);
  const sourceProbe = JSON.parse(sourceProbeRaw);
  assert.equal(
    sourceProbe.rows,
    3,
    "Source recovery probe must contain three synthetic rows."
  );

  run("pg_dump", [
    "--format=custom",
    "--compress=6",
    "--no-owner",
    "--no-privileges",
    "--schema=recovery_rehearsal",
    "--file",
    archivePath,
    sourceUrlRaw
  ]);

  const archiveBytes = statSync(archivePath).size;
  assert.ok(
    archiveBytes > 512,
    "Recovery archive is unexpectedly small."
  );
  const archiveSha256 = createHash("sha256")
    .update(readFileSync(archivePath))
    .digest("hex");

  const resetHelp = run(
    "supabase",
    ["db", "reset", "--help"],
    { cwd: rehearsalDir }
  );
  const resetArgs = ["db", "reset", "--local"];
  if (resetHelp.includes("--no-seed")) {
    resetArgs.push("--no-seed");
  }
  run("supabase", resetArgs, { cwd: rehearsalDir });
  probePresent = false;

  const rebuiltApplicationRaw = psql(
    applicationFingerprintSql
  );
  const rebuiltApplication = JSON.parse(
    rebuiltApplicationRaw
  );
  assert.deepEqual(
    rebuiltApplication,
    sourceApplication,
    "Reviewed migrations must rebuild the exact tested application schema/RLS/function/policy fingerprint."
  );

  const probeAfterReset = psql(
    "select count(*) from pg_namespace where nspname = 'recovery_rehearsal';"
  );
  assert.equal(
    probeAfterReset,
    "0",
    "Database reset must remove the synthetic recovery probe before restore."
  );

  run("pg_restore", [
    "--exit-on-error",
    "--no-owner",
    "--no-privileges",
    "--dbname",
    sourceUrlRaw,
    archivePath
  ]);
  probePresent = true;

  const restoredProbeRaw = psql(
    probeFingerprintSql
  );
  const restoredProbe = JSON.parse(
    restoredProbeRaw
  );
  assert.deepEqual(
    restoredProbe,
    sourceProbe,
    "Restored synthetic data fingerprint must exactly match the pre-reset backup."
  );

  const finalApplication = JSON.parse(
    psql(applicationFingerprintSql)
  );
  assert.deepEqual(
    finalApplication,
    sourceApplication,
    "Synthetic data restore must not change the rebuilt NIVEDGE application schema fingerprint."
  );

  removeProbe();

  const probeStillExists = psql(
    "select count(*) from pg_namespace where nspname = 'recovery_rehearsal';"
  );
  assert.equal(
    probeStillExists,
    "0",
    "Source recovery probe cleanup must be verified."
  );

  const applicationFingerprintSha256 = createHash(
    "sha256"
  )
    .update(sourceApplicationRaw)
    .digest("hex");
  const probeFingerprintSha256 = createHash("sha256")
    .update(sourceProbeRaw)
    .digest("hex");

  const evidence = {
    version: 2,
    scope: "local-disposable-development-rehearsal",
    sourceHost: "loopback",
    sourceDatabase,
    archive: {
      content: "synthetic recovery schema and data only",
      bytes: archiveBytes,
      sha256: archiveSha256
    },
    fingerprints: {
      applicationSchemaSha256:
        applicationFingerprintSha256,
      syntheticDataSha256: probeFingerprintSha256
    },
    inventory: {
      tables: sourceApplication.tables.length,
      columns: sourceApplication.columns.length,
      constraints: sourceApplication.constraints.length,
      indexes: sourceApplication.indexes.length,
      functions: sourceApplication.functions.length,
      policies: sourceApplication.policies.length,
      migrations: sourceApplication.migrations.length,
      syntheticProbeRows: sourceProbe.rows
    },
    assertions: {
      reviewedMigrationsRebuiltApplicationSchema: true,
      applicationSchemaFingerprintMatchedAfterReset: true,
      syntheticArchiveCreated: true,
      syntheticDataRestoredAfterReset: true,
      syntheticDataFingerprintMatched: true,
      applicationSchemaUnchangedByDataRestore: true,
      sourceProbeRemoved: true
    }
  };

  writeFileSync(
    evidencePath,
    JSON.stringify(evidence, null, 2) + "\n",
    {
      encoding: "utf8",
      mode: 0o600
    }
  );

  console.log(
    `Development database recovery rehearsal passed: reviewed migrations rebuilt ${evidence.inventory.tables} application tables / ${evidence.inventory.functions} functions with an exact schema fingerprint, ${evidence.inventory.syntheticProbeRows} synthetic rows were restored from archive, and the recovery probe was removed.`
  );
} finally {
  if (probePresent) {
    try {
      removeProbe();
    } catch {
      // Best-effort cleanup; the primary test failure remains authoritative.
    }
  }
  rmSync(workDir, {
    recursive: true,
    force: true
  });
}
