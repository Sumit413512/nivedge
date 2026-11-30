# Development Failed-Migration Recovery Rehearsal — 2026-12-01

Status: implemented on the development branch; acceptance requires the isolated product rehearsal to pass on the exact commit.

## Purpose

NIVEDGE must prove that a migration failure does not silently become a partially accepted schema state and that the disposable development stack can return to the exact reviewed migration baseline afterward.

This is a development-only recovery rehearsal. It does not promote, modify or test the hosted NIVEDGE Development project and does not establish production migration rollback acceptance.

## Isolation boundary

The executable rehearsal:

- accepts only a loopback PostgreSQL connection;
- writes the intentional failure migration only into the copied migration directory under `$PRODUCT_REHEARSAL_DIR/supabase/migrations`;
- never writes the intentional migration into the repository migration set;
- contains no hosted project ref, production secret, external network request, broker transport or real customer data.

The intentional migration version is `20991201000000`, chosen only as a disposable future-version sentinel.

## Procedure

After the normal disposable database recovery rehearsal has returned the local stack to a clean reviewed state:

1. Fingerprint the NIVEDGE-owned `public` / `private` application catalog, including:
   - tables and RLS flags;
   - columns;
   - constraints;
   - indexes;
   - function definitions;
   - policies;
   - migration receipts.
2. Record the reviewed migration receipt count.
3. Create a temporary migration in the disposable copy which:
   - creates `public.nivedge_failed_migration_probe`;
   - writes one synthetic row;
   - deliberately raises `NIVEDGE_INTENTIONAL_MIGRATION_FAILURE`.
4. Run `supabase db reset --local` and require a non-zero exit attributable to that intentional marker.
5. Verify immediately after the failed reset:
   - migration version `20991201000000` has no receipt;
   - `public.nivedge_failed_migration_probe` does not exist;
   - the application catalog fingerprint still equals the last reviewed baseline;
   - the reviewed migration receipt count is unchanged.
6. Remove the temporary failed migration from the disposable copy.
7. Run a clean local reset with only reviewed migrations.
8. Require the recovered application fingerprint to equal the original baseline exactly.
9. Verify the failed migration receipt and probe table remain absent.
10. Retain only a small JSON evidence artifact.

## Acceptance meaning

A passing run demonstrates that, in the isolated local Supabase rehearsal:

- an intentionally failed migration is not recorded as applied;
- its DDL/data does not survive as a partial application;
- the previously reviewed migration state remains authoritative;
- removing the bad migration and resetting from the reviewed set returns the exact catalog fingerprint;
- the normal Auth/product browser journey can still run after recovery.

## Evidence artifact

The workflow uploads `failed-migration-recovery-evidence.json` only. It records:

- the intentional migration version;
- reviewed migration count;
- baseline and recovered application SHA-256 fingerprints;
- explicit assertions for expected failure, absent receipt, atomic DDL rollback, preserved reviewed state and clean recovery.

No database dump, secret, hosted data or intentionally failing migration file is uploaded.

## What this does not prove

This rehearsal does not:

- execute a migration failure against hosted NIVEDGE Development or production;
- prove a production provider's restore/PITR behavior;
- prove rollback of an externally committed irreversible migration;
- select production RPO/RTO;
- close issue #16 or any legal/broker/data/production gate.

Production schema promotion still requires the designated production environment, approved backup/restore point, change control, migration/RLS verification and live operational acceptance.
