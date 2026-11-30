# Backup and Recovery Plan v0.2

Last updated: 2026-12-01

## Objectives
Preserve source history, database integrity, legal/audit evidence and recoverability without treating platform defaults as a tested restore strategy.

## Source / configuration
- GitHub is the canonical source history. Current repository visibility does not make Git an acceptable secret store.
- Protected data/secrets are not stored in Git; approved provider/environment secret systems hold them.
- Release evidence records source SHA, migration set, approved deployment identity and verification result.
- Critical operational configuration that is safe to version is documented as code/Markdown.

## Current development boundary
- Dedicated NIVEDGE Development Supabase is `pnnnujpxugsuiqmcatcz`; the PlaceAI-associated project remains forbidden.
- Cloudflare Workers is the verified development/preview hosting path.
- The isolated product rehearsal now performs a loopback-only destructive recovery cycle on its disposable database: it fingerprints the NIVEDGE application schema, backs up deterministic synthetic application data, rebuilds the database from reviewed migrations with `supabase db reset --local`, restores the synthetic archive, verifies exact schema/data fingerprints, then removes the probe and raw dump.
- The executable development database drill is documented in `docs/09-testing/23_DEVELOPMENT_DATABASE_RECOVERY_2026-12-01.md`, and the intentional failed-migration recovery drill in `docs/09-testing/24_DEVELOPMENT_FAILED_MIGRATION_RECOVERY_2026-12-01.md`; their JSON artifacts are evidence of local mechanics only.
- Development backup/recovery evidence does not establish production RPO/RTO or production restore acceptance.
- Production persistence/hosting is not yet designated.

## Supabase database
Before production launch, verify the actual production project's backup entitlement, retention, restore workflow and ownership. Platform backups are a recovery input, not proof of restore readiness.

For high-integrity trading/evidence data:
- all schema changes are immutable reviewed migrations;
- destructive DDL requires explicit impact analysis and confirmed backup/restore point;
- critical evidence/order/fill/audit records use append-oriented design where possible;
- migration applies record timestamp, source SHA and result;
- Point-in-Time Recovery, if selected/required by the production plan, is verified rather than assumed.

## Storage
If Supabase Storage or another object store is introduced, bucket/object backup requirements depend on classification. Regulatory/evidence documents require a documented export/recovery path; non-critical assets may use a lower recovery tier.

## Recovery priorities
P0: prevent incorrect live execution and preserve order/evidence truth.
P1: restore authentication, database/API and reconciliation.
P2: restore marketplace/public discovery.
P3: restore non-critical analytics/content tooling.

## Recovery procedure
1. Declare incident and freeze risky writes/order submission when integrity is uncertain.
2. If application writes themselves should stop, enable the fail-closed maintenance write gate and verify its 503 contract while keeping health/read-only access available.
3. Identify last known good application revision, schema migration and authoritative broker/database state.
4. Preserve logs/audit evidence before destructive repair.
5. Restore or forward-fix in an approved non-production/recovery environment when possible.
6. Reconcile broker orders/fills independently before reopening any execution path.
7. Run data-integrity queries, Auth/RLS tests and application runtime/security smoke tests.
8. Redeploy/restore the explicitly approved target.
9. Verify live paths and record source/deployment evidence.
10. Complete post-incident review.

## Required restore exercises
The disposable local migration-rebuild plus synthetic-data backup/restore mechanics are continuously rehearsed in the isolated product workflow. Before production acceptance, that evidence must be extended to the actually designated production/recovery model:
- test application rollback/redeployment using the selected production hosting platform;
- test the database restore procedure available under the actual production Supabase plan;
- local failed-migration recovery is now rehearsed by injecting a disposable intentional failure, verifying no receipt/partial DDL survives, then rebuilding the exact reviewed catalog; repeat this against the designated production/recovery change-control process before launch;
- test broker reconciliation from an interrupted/unknown order state;
- verify maintenance-mode containment does not substitute for backup/restore itself.

## RPO/RTO
Final numeric production RPO/RTO is not invented from development evidence. It must be selected from business risk, production database/hosting capabilities and broker reconciliation requirements, then tested in the designated production/recovery model.
