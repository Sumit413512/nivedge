# Development Database Recovery Rehearsal — 2026-12-01

Status: implemented on the development branch; acceptance requires the isolated product rehearsal to pass on the exact commit.

## Purpose

NIVEDGE needs executable evidence that database recovery is more than a written procedure. This rehearsal proves the mechanics only against the disposable local Supabase/PostgreSQL stack used by CI. It does **not** claim production backup entitlement, production RPO/RTO, hosted restore acceptance or customer-data recovery.

## Rehearsal boundary

The recovery test is intentionally restricted to a PostgreSQL URL whose host is loopback only:

- `127.0.0.1`
- `localhost`
- `::1`

It does not contain the dedicated hosted NIVEDGE Development project reference, the forbidden PlaceAI-associated project reference, a hosted Supabase URL, production credentials or external network calls.

## Procedure

The isolated product rehearsal:

1. Starts the disposable local Supabase database with the reviewed NIVEDGE migrations.
2. Creates a temporary `recovery_rehearsal.probe` schema containing three deterministic synthetic rows.
3. Captures a source fingerprint covering:
   - `public`, `private` and rehearsal table inventory;
   - table RLS and forced-RLS flags;
   - `public` / `private` function identity signatures;
   - `public` / `private` RLS policies;
   - Supabase migration receipt versions;
   - the synthetic probe row count and deterministic data digest.
4. Creates a PostgreSQL custom-format full database archive using `pg_dump --no-owner --no-privileges`.
5. Creates a **separate** disposable recovery database on the same local PostgreSQL server.
6. Restores the archive with `pg_restore --exit-on-error --no-owner --no-privileges`.
7. Recomputes the target fingerprint and requires an exact match with the source.
8. Drops the recovery database and removes the source probe schema.
9. Verifies both cleanup actions.
10. Deletes the raw dump archive and retains only a small JSON evidence record for the workflow artifact.

## Evidence artifact

The workflow uploads only `database-recovery-evidence.json`. It records:

- archive byte size and SHA-256;
- restored fingerprint SHA-256;
- counts of tables, functions, policies, migrations and synthetic probe rows;
- explicit pass/fail assertions for archive creation, separate-database restore, fingerprint match and cleanup.

The raw PostgreSQL dump is never uploaded as a workflow artifact and is deleted from the runner.

## CI controls

`npm run test:development-database-recovery` is a source-level contract check. It requires:

- loopback-only database enforcement;
- `pg_dump`, `pg_restore`, `createdb` and `dropdb`;
- owner/privilege suppression and fail-fast restore behavior;
- schema/RLS/function/policy/migration/data fingerprinting;
- cleanup in a `finally` boundary;
- product-rehearsal execution after migrations but before browser fixtures;
- upload of the evidence JSON only;
- absence of hosted project references, hosted Supabase URLs and production resource dependencies.

The actual dump/restore runs only inside the isolated product rehearsal where a disposable database exists.

## What this proves

A passing exact-head product rehearsal proves that the current reviewed development schema can be exported from the disposable local stack, restored into a separate local database, and reproduce the tested application-schema/RLS/function/policy/migration/data fingerprint.

## What this does not prove

This rehearsal does **not**:

- restore the hosted NIVEDGE Development project;
- copy or validate real customer data;
- exercise a production Supabase backup product or Point-in-Time Recovery;
- establish production RPO/RTO;
- designate the production persistence/Auth environment;
- activate broker transport, live execution or licensed market data;
- close production gate #16.

Production restore acceptance must still be performed against the explicitly designated production/recovery environment and its actual backup entitlement before launch.
