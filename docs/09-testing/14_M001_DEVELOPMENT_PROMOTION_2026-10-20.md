# M001 development migration and type compatibility — 2026-10-20

Status: DEVELOPMENT MIGRATION APPLIED — APPLICATION TYPES COMPILE

The user authorized migration promotion, database types/compatibility and subsequent development sign-in/API testing. The exact rehearsed M001 transaction is promoted as `supabase/migrations/20261019185554_core_identity_compliance.sql` and applied only to NIVEDGE Development `pnnnujpxugsuiqmcatcz`. The draft remains as an immutable rehearsal reference. Production application remains unapproved; PlaceAI is forbidden.

## Migration identity and history

Supabase CLI `2.121.0` created the migration file with `migration new`; its final version was reconciled to the actual connector-assigned remote ledger version, not an invented timestamp. The UTC ledger date is 2026-10-19; the user-facing work date is 2026-10-20 in Asia/Calcutta.

The dedicated project's six completed rehearsal setup/cleanup receipts were preserved remotely. Six comment-only local baseline markers use those exact known versions/names. Their net schema before M001 was verified empty. These markers deliberately do not replay the temporary rehearsal DDL; original statements remain in the remote audit ledger. A fresh installation executes only the final M001 transaction. No migration history was deleted or rewritten, and no project was reset. Compare the seven local version/name pairs with the remote ledger before future development migration operations.

[The promotion manifest](../../supabase/m001-promotion.json) pins the exact migration and generated type fingerprints. The retained change-control guard checks the exact allowlist, rejects executable content in receipt markers and requires the promoted transaction to equal the rehearsed draft. Adversarial tests reject additional/missing migrations, SQL/type drift, executable receipt content and production approval changes.

## Database and type evidence

After application, all **39 cases / 66 assertions** passed again under actual API database roles. The seven-table RLS/policy/grant inventory remained intact, with zero fixture Auth users and product rows after rollback. [Promotion evidence](../../supabase/tests/m001_promotion_evidence.json) records observed results, inventory, advisors and ledger versions. These are development observations, not production acceptance.

Types were generated directly from the applied dedicated project using the Supabase connector. All browser/server/proxy clients now use `Database` generics. The compile-only compatibility contract covers every M001 table, the permitted profile/consent payloads, nullable fields and rejection of unknown broker tables, numeric owner IDs and server-owned timestamp overrides. Generated whole-table types do not encode grants or RLS; runtime API payloads must remain narrower and database policies remain authoritative.

Security advisors are clean. Informational unused-index notices on the otherwise empty development schema retain the foreign-key coverage rationale from [the rehearsal](13_M001_DATABASE_REHEARSAL_2026-10-19.md). This is not representative load/performance acceptance.

## Data handling and recovery

The classification review remains the existing C0 published legal documents, C2 identity/membership/consent/compliance sources and C4 secret exclusion. No new fields or secret storage were added. Retention periods remain policy/legal gated; development fixtures are synthetic and promptly removed. Consent immutability is preserved.

For this empty development baseline only, the previously verified explicit rehearsal cleanup can remove M001 after confirming no product data exists. Once real data exists, do not run that cleanup: back up/export as appropriate and use a separately reviewed forward fix preserving consent evidence. Never remove managed Auth/Storage schemas or PlaceAI data. Rollback of application deployment does not roll back database migrations.

## Next batch

Controlled development password sign-in and API testing must verify real Auth-issued tokens, SSR cookies, signed-out denial, owner/cross-user isolation, refresh/sign-out behavior and non-cacheable responses. No primary sign-in method, live trading, feed or paper persistence is enabled by this migration/type batch. Gate 4 remains open.
