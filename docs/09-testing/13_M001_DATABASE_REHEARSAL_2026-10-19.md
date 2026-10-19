# M001 database rehearsal — 2026-10-19

Status: EXECUTED IN DEDICATED DEVELOPMENT — REPEATABILITY AND CLEANUP PASSED

Target: **NIVEDGE Development**, `pnnnujpxugsuiqmcatcz`, organization `eozsadswklquykxkviia`, Mumbai `ap-south-1`, PostgreSQL `17.11.0.003`.

Production remains untouched. PlaceAI-associated `cnpsvfpcxbrygynihlxs` was not queried or modified. No runtime connection, Auth configuration, deployment secret or executable source migration was activated.

## Executed coverage

The [39-case matrix](09_M001_RLS_TEST_MATRIX_V0_1.md) now has an [executable generator](../../scripts/m001-rehearsal.mjs) and [operator instructions](../../supabase/tests/README.md). Each combined mutation case executes INSERT, UPDATE and DELETE independently, producing **49 matrix assertions**. Seven service-role positive controls and ten unfiltered organization-isolation controls add **17 assertions**, for **66 per run**.

Each SQL assertion verifies `current_user` and `auth.uid()` before executing as `anon`, `authenticated` or `service_role`. Denial requires the exact permission SQLSTATE `42501`, uniqueness SQLSTATE `23505`, or exactly zero visible/affected rows. Unexpected errors and missing positive rows fail execution. Each subtest's writes roll back independently. The final transaction rolls back all synthetic Auth identities and fixture records.

| Cycle | Candidate | Access results | Cleanup |
| --- | --- | --- | --- |
| 1 | Original reviewed draft | 39/39 cases, 66/66 assertions passed | Passed after explicit policy dependency repair |
| 2 | Repaired draft | 39/39 cases, 66/66 assertions passed | Passed |
| 3 | Same repaired draft | 39/39 cases, 66/66 assertions passed; identical results and inventory to cycle 2 | Passed |

Total executed: **198 assertions** across three cycles. The final candidate has two matching complete setup/test/cleanup cycles. [Machine-readable evidence](../../supabase/tests/m001_rehearsal_evidence.json) records individual observed SQLSTATE/row results, exact final inventory, source SHA-256 fingerprints, advisor output and development migration receipts. CI validates the fingerprints and recorded coverage; CI does not itself contact this database.

## Findings and repairs

- Added `organizations_created_by_idx` for the previously uncovered creator foreign key.
- Removed `expert_profiles_organization_id_idx`, already covered by its unique index, and `user_consents_user_id_idx`, covered by the leading column of the unique `(user_id, terms_version_id)` index.
- Supabase's default service-role grants included TRUNCATE, REFERENCES and TRIGGER. The draft now explicitly revokes ambient ALL before granting only SELECT/INSERT/UPDATE/DELETE. Normal API-role grants and policies were already correct.
- Initial explicit RESTRICT cleanup encountered the organization policy's dependency on memberships. PostgreSQL rolled back the failed cleanup atomically; all seven tables remained and there were zero Auth users. The repaired cleanup explicitly drops that policy before the membership table. No CASCADE or project reset was used.

## Final inventory and advisors

Both final-candidate inspections matched: **7 public tables with RLS enabled, 10 policies, 4 update triggers and 16 indexes**. Anonymous access is limited to terms SELECT. Authenticated table privileges are SELECT, plus precisely the reviewed profile/consent column INSERT/UPDATE grants. Service-role privileges are exactly the four DML verbs. The private trigger function is invoker-security with an empty search path and no anon/authenticated EXECUTE privilege.

Security advisors returned **zero findings**. The missing-foreign-key-index finding was resolved. Three informational [unused-index notices](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index) remain while the empty candidate exists: creator, regulatory expert and consent terms foreign-key indexes. They are retained because tiny rollback-only fixtures cannot establish representative workload statistics; assess real query plans before production. There were no other performance findings on the repaired candidate.

## Cleanup and recovery

After each successful test run, all seven product tables and Auth users contained zero rows. The [explicit cleanup](../../supabase/tests/m001_rehearsal_cleanup.sql) refuses nonempty or unexpected inventories, removes only rehearsal-owned objects in dependency order, then removes the newly created empty private schema. Final baseline: **zero public product objects, zero private schema, zero Auth users**. Security and performance advisors both returned zero findings after final cleanup. Six development migration receipts deliberately remain as setup/cleanup audit history. They are not committed executable source migrations and must not be treated as an active M001 schema.

Recovery for a failed test is transaction rollback, inspect the exact failure, repair the source and rerun. Recovery for failed DDL cleanup is its atomic rollback; inspect dependencies and revise the explicit object list. Never reset a project or remove managed Auth/Storage objects.

## Remaining gate work

The harness and database rehearsal batch is complete. M001 still needs a reviewed source-migration promotion package, generated database types and application compatibility verification, followed by controlled development Auth/API wiring and HTTP/browser acceptance. This rehearsal verifies database roles/policies, not sign-in, JWT signature validation, API schema-cache behavior, representative load or production readiness. Gate 4 remains open.
