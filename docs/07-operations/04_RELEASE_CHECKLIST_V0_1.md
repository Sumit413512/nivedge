# Release Checklist v0.2

Last updated: 2026-12-01

## Scope and evidence
- [ ] Release requirements/issue IDs identified.
- [ ] PR/change reviewed; no unrelated risky changes.
- [ ] Data/privacy/security/compliance impact reviewed.
- [ ] Rollback/forward-fix and maintenance/containment approach defined where relevant.
- [ ] Exact source SHA is recorded for every acceptance claim.

## Source / dependencies
- [ ] No secrets committed.
- [ ] Lockfile current and reviewed for material dependency change.
- [ ] CI uses read-only default permissions except explicitly justified jobs.
- [ ] Dependency/security audit findings reviewed.

## Database
When applicable:
- [ ] Migration promoted from reviewed draft.
- [ ] Apply/test completed only in an approved NIVEDGE non-production environment.
- [ ] RLS/grants/policies/functions inspected.
- [ ] Supabase security/performance advisors reviewed when applicable.
- [ ] Backup/restore point and repair plan confirmed for destructive changes.
- [ ] PlaceAI/NIVEDGE project isolation remains intact.
- [ ] Production migration is blocked unless a production environment has been explicitly designated and accepted.

## Automated verification
- [ ] `npm ci --ignore-scripts`.
- [ ] Foundation/product-gate/change-control checks pass.
- [ ] Secret/dependency checks pass.
- [ ] Typecheck passes.
- [ ] Production build passes.
- [ ] Public-build artifact policy passes.
- [ ] Edge correlation/source-redaction regression passes when Worker/request-boundary code is in scope.
- [ ] Production-mode runtime smoke passes.
- [ ] Maintenance-mode regression passes when request/runtime controls are in scope.
- [ ] Development performance regression passes; treat it only as a regression guard, not production capacity evidence.
- [ ] Unit/integration/e2e tests relevant to the change pass.

## Product QA
- [ ] Empty/loading/error/unauthorized/session-expired states checked for changed flows.
- [ ] Keyboard/accessibility checks completed for changed UI.
- [ ] Browser runtime diagnostics checked for console errors, page exceptions, unexpected same-origin request failures and same-origin 5xx responses when the product-browser rehearsal applies.
- [ ] Captured development server runtime log checked for fatal/unhandled markers and configured rehearsal DB/admin secret-value exposure when the product-browser rehearsal applies.
- [ ] Mobile/tablet/desktop/wide responsive checks completed for changed UI.
- [ ] Evidence provenance labels remain correct.
- [ ] Paper/simulation/live boundaries remain correct.
- [ ] Product-browser rehearsal passes when the workflow path filter applies.

## Deployment
- [ ] Preview/integration environment verified when applicable.
- [ ] Environment variable names/scopes reviewed without exposing values.
- [ ] Current development path: Cloudflare Preview/Development evidence is tied to the approved SHA.
- [ ] Cloudflare Preview/Development probes return a valid unique server-owned correlation ID on tested requests when edge request handling is in scope.
- [ ] Database migration ordering is compatible with application deployment.
- [ ] Vercel candidate deployment is **not** claimed as production acceptance while publication readiness remains fail-closed.
- [ ] `nivedge.net` remains protected from anonymous public access until final release acceptance.
- [ ] Automatic Vercel preview/custom-domain promotion remains disabled before release.
- [ ] Protected Vercel candidate passes `npm run check:vercel-promotion-candidate -- --deployment-sha <vercel-git-sha> --main-sha <current-main-sha> --ready-state READY --sso-scope all --auto-assign-custom-domains false`; stale candidates with runtime/config/workflow drift are rejected.
- [ ] Production deployment is **not** claimed until Vercel hosting plus the production Auth/persistence environment are explicitly accepted.
- [ ] Vercel rollback/promotion, secrets and health/security verification are documented and exercised before public release.

## Live verification
For the actual approved target:
- [ ] `/healthz` verified.
- [ ] Critical public/private boundaries verified.
- [ ] Console/network/runtime errors checked when tooling is available.
- [ ] Critical API/provider paths checked only with approved credentials/data rights.
- [ ] Screenshots/responsive inspection captured when user-facing changes require it.
- [ ] Regression pass completed.

No release is accepted solely because GitHub, Cloudflare, Vercel or another hosting provider reports deployment success.
