# Backup and Recovery Plan v0.1

## Objectives
Preserve source history, database integrity, legal/audit evidence and recoverability without treating platform defaults as a tested restore strategy.

## Source / configuration
- GitHub private repository is canonical source history.
- Protected data/secrets are not stored in Git; provider environment systems hold secrets.
- Release evidence records source SHA, migration set and deployed Vercel revision.
- Critical operational configuration that is safe to version is documented as code/Markdown.

## Supabase database
Before production launch verify the actual project's backup entitlement and retention in Supabase. Platform backups are a recovery input, not proof of restore readiness.

For high-integrity trading/evidence data:
- all schema changes are immutable migrations;
- destructive DDL requires explicit impact analysis and confirmed backup/restore point;
- critical evidence/order/fill/audit records use append-oriented design where possible;
- migration applies record timestamp, source SHA and result;
- Point-in-Time Recovery, if enabled/required by the selected plan, is verified rather than assumed.

## Storage
If Supabase Storage is introduced, bucket/object backup requirements depend on classification. Regulatory/evidence documents require a documented export/recovery path; avatars/non-critical assets may use a lower recovery tier.

## Recovery priorities
P0: prevent incorrect live execution and preserve order/evidence truth.
P1: restore authentication, database/API and reconciliation.
P2: restore marketplace/public discovery.
P3: restore non-critical analytics/content tooling.

## Recovery procedure
1. Declare incident and freeze risky writes/order submission when integrity is uncertain.
2. Identify last known good application revision, schema migration and authoritative broker/database state.
3. Preserve logs/audit evidence.
4. Restore or forward-fix in a non-production/recovery environment when possible.
5. Reconcile broker orders/fills independently before reopening execution.
6. Run data-integrity queries, auth/RLS tests and application smoke tests.
7. Redeploy/restore production.
8. Verify live paths and record evidence.
9. Complete post-incident review.

## Required restore exercises
Before Gate 6/production acceptance: test application rollback; test database restore procedure available under the actual Supabase plan; test a failed-migration recovery; test broker reconciliation from an interrupted/unknown order state.

## RPO/RTO
Final numeric RPO/RTO is not invented at Gate 1. It must be selected from business risk, Supabase plan capability and broker reconciliation requirements, then tested.