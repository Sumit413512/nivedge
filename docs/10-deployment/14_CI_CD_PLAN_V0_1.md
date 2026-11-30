# CI/CD Plan v0.2

Last updated: 2026-12-01

## Source flow

GitHub `main` is canonical source history.

Current hosted development flow:
pull request → CI + applicable Cloudflare Preview/product/Auth rehearsals → review/merge → merged-main CI → Cloudflare Development deployment/probes.

The product-browser workflow is path-scoped and runs for product/source/Auth/database changes rather than documentation-only changes.

Production promotion is not defined until a production hosting/environment target is explicitly approved.

## GitHub CI baseline

Node 22, npm cache and deterministic `npm ci --ignore-scripts`.

The verify job includes:
- foundation/product/change-control guards;
- secret/dependency/tooling audits;
- Cloudflare deployment and inactive edge-budget controls;
- domain/execution/paper/research/options regressions;
- project-isolation checks;
- strict TypeScript;
- production build;
- public build-artifact policy;
- production-mode runtime smoke;
- maintenance-mode runtime smoke;
- bounded development production-runtime performance smoke.

Customer Auth rehearsal is separately scoped and may short-circuit when a PR does not touch its defined Auth/runtime paths.

Default workflow permissions remain `contents: read` except narrowly justified operations.

## Quality gates before merge/promote
- requirement/issue trace;
- security/data impact;
- relevant tests/build/runtime smoke green;
- migration/RLS review where applicable;
- preview QA for affected hosted surfaces;
- isolated browser/Auth evidence when its path scope applies;
- external broker/API evidence only when the required provider rights actually exist.

## Database delivery

SQL draft → architecture/security review → approved NIVEDGE non-production migration/rehearsal → RLS/authorization/advisor checks → migration promotion within that environment.

Production SQL delivery remains blocked until an explicit production NIVEDGE persistence environment and its backup/RLS/secret/recovery acceptance are approved.

## Cloudflare development/preview

Cloudflare Preview and stable Development are current verified hosted development paths.

A successful Worker build/deploy proves hosting integration, not production readiness. Stable development verification additionally checks health, route enablement and privacy/security boundaries.

## Production

Production source revision, hosting target, persistence environment and secret/provider bindings must be explicitly identifiable and approved before promotion.

The current Cloudflare development choice does not automatically designate Cloudflare production. Vercel remains optional/historical unless explicitly selected again.

## Failure behavior

Failed CI blocks promotion. Failed hosted deployment triggers investigation/rollback/forward-fix rather than repeated blind redeploy.

Failed or uncertain database migration/provider execution state triggers containment plus authoritative reconciliation/inspection before further writes.

If application mutations themselves should freeze during an incident, the maintenance write gate can be used as containment; it does not replace database restore, deployment rollback or execution reconciliation.

## Release evidence

Record source SHA, CI run, relevant browser/Auth run, migration IDs, preview/development deployment evidence, health/security probes, user-facing QA when relevant and unresolved risks.

Do not record development performance-smoke timings as production capacity or SLA evidence.
