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

Supabase-managed schemas such as Auth, Realtime and Storage are treated as platform baseline rather than application-owned backup content. The rehearsal therefore verifies the NIVEDGE-owned recovery path: rebuild reviewed application schema from migrations, then restore deterministic synthetic application data.

## Procedure

The isolated product rehearsal:

1. Starts the disposable local Supabase database with the reviewed NIVEDGE migrations.
2. Creates a temporary `recovery_rehearsal.probe` schema containing three deterministic synthetic rows.
3. Captures an application fingerprint covering:
   - `public` / `private` table inventory and RLS flags;
   - columns, constraints and indexes;
   - function identity plus definition fingerprints;
   - RLS policies;
   - Supabase migration receipt versions.
4. Captures the deterministic synthetic probe row count and data digest.
5. Creates a PostgreSQL custom-format archive of **only** the synthetic recovery schema/data using `pg_dump --schema=recovery_rehearsal --no-owner --no-privileges`.
6. Runs `supabase db reset --local` in the isolated product project, rebuilding the database from reviewed migrations on the same clean Supabase platform baseline.
7. Requires the rebuilt application fingerprint to match the pre-reset fingerprint exactly.
8. Verifies that reset removed the synthetic probe.
9. Restores the synthetic archive using `pg_restore --exit-on-error --no-owner --no-privileges`.
10. Requires the restored synthetic data digest to match the pre-reset backup exactly and confirms the application schema fingerprint did not change.
11. Removes the recovery probe and verifies cleanup.
12. Deletes the raw dump archive and retains only a small JSON evidence record for the workflow artifact.

## Evidence artifact

The workflow uploads only `database-recovery-evidence.json`. It records:

- synthetic archive byte size and SHA-256;
- application-schema fingerprint SHA-256;
- synthetic-data fingerprint SHA-256;
- counts of tables, columns, constraints, indexes, functions, policies, migrations and synthetic probe rows;
- explicit pass/fail assertions for migration rebuild, schema match, synthetic archive restore, data match and cleanup.

The raw PostgreSQL dump is never uploaded as a workflow artifact and is deleted from the runner.

## CI controls

`npm run test:development-database-recovery` is a source-level contract check. It requires:

- loopback-only database enforcement;
- `pg_dump`, `pg_restore` and local `supabase db reset`;
- owner/privilege suppression and fail-fast restore behavior;
- schema/RLS/column/constraint/index/function/policy/migration/data fingerprinting;
- cleanup in a `finally` boundary;
- product-rehearsal execution after initial migrations but before browser fixtures;
- upload of the evidence JSON only;
- absence of hosted project references, hosted Supabase URLs and production resource dependencies.

The destructive reset/restore runs only inside the disposable product rehearsal database.

## Why the application/platform boundary matters

A first implementation attempted to restore a full dump into a plain second PostgreSQL database. That correctly failed on Supabase-managed Realtime internals, because those objects expect the platform baseline and are not NIVEDGE-owned recovery artifacts.

The corrected rehearsal therefore matches the intended responsibility boundary:

- Supabase platform baseline is recreated by Supabase itself;
- NIVEDGE application schema is recreated from reviewed immutable migrations;
- application data backup/restore mechanics are tested independently with deterministic synthetic data.

## What this proves

A passing exact-head product rehearsal proves that the current reviewed NIVEDGE development schema can be rebuilt from migrations on a clean disposable Supabase database, preserving the tested schema/RLS/function/policy/migration fingerprint, and that backed-up synthetic application data can be restored exactly afterward.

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
