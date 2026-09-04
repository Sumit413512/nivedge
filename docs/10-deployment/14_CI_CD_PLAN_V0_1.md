# CI/CD Plan v0.1

## Source flow
GitHub `main` is canonical. Vercel Git integration builds/deploys source revisions. Pull requests/branches should produce preview deployments where project settings permit.

## GitHub CI baseline
Node 22, npm cache, deterministic `npm ci --ignore-scripts`, foundation verification, secret-pattern scan, positive product-gate check, Supabase draft/migration change-control check, strict TypeScript, production build and production-mode runtime smoke.

Default workflow permissions remain `contents: read`. Temporary write permission is not retained after one-time bootstrap operations.

## Quality gates before merge/promote
- requirement/issue trace;
- security/data impact;
- tests/build/runtime smoke green;
- migration/RLS review where applicable;
- preview QA for UI changes;
- external broker/API test evidence for connector changes.

## Database delivery
SQL draft -> review -> non-production migration -> RLS/authorization tests -> Supabase advisors -> migration promotion -> production change window -> post-apply verification. CI intentionally blocks casual executable migrations while the gate is closed.

## Vercel production
Production source revision must be identifiable. Vercel 'success' proves deployment/build integration, not product acceptance. Required follow-up is real route/runtime/live QA.

## Failure behavior
Failed CI blocks promotion. Failed production deployment triggers rollback/repair rather than repeated blind redeploy. Failed/uncertain database migration or broker execution state triggers investigation/reconciliation before further writes.

## Release evidence
Record source SHA, CI run, test result, migration IDs, Vercel deployment, live verification, screenshots and unresolved risks in release documentation.