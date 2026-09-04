# Release Checklist v0.1

## Scope and evidence
- [ ] Release requirements/issue IDs identified.
- [ ] PR/change reviewed; no unrelated risky changes.
- [ ] Data/privacy/security/compliance impact reviewed.
- [ ] Rollback/forward-fix defined.

## Source / dependencies
- [ ] No secrets committed.
- [ ] Lockfile current and reviewed for material dependency change.
- [ ] CI uses read-only default permissions except explicitly justified jobs.
- [ ] Dependabot/security findings reviewed.

## Database
When applicable:
- [ ] Migration promoted from reviewed draft.
- [ ] Non-production apply/test completed.
- [ ] RLS/grants/policies inspected.
- [ ] Supabase security and performance advisors reviewed.
- [ ] Backup/restore point and repair plan confirmed for destructive changes.

## Automated verification
- [ ] `npm ci --ignore-scripts`.
- [ ] Foundation/product-gate/change-control checks pass.
- [ ] Secret scan passes.
- [ ] Typecheck passes.
- [ ] Production build passes.
- [ ] Runtime smoke passes.
- [ ] Unit/integration/e2e tests relevant to change pass.

## Product QA
- [ ] Empty/loading/error/unauthorized/session-expired states checked.
- [ ] Keyboard/accessibility checks completed for changed UI.
- [ ] Mobile/tablet/desktop/wide responsive checks completed.
- [ ] Evidence provenance labels remain correct.
- [ ] Paper/simulation/live boundaries remain correct.

## Deployment
- [ ] Preview/integration environment verified.
- [ ] Environment variable names/scopes reviewed without exposing values.
- [ ] Vercel production deploy tied to approved SHA.
- [ ] Database migration ordering compatible with application deployment.

## Live verification
- [ ] Real production routes opened.
- [ ] `/healthz` verified.
- [ ] Console/network/runtime errors checked.
- [ ] Critical API/provider paths checked.
- [ ] Screenshots captured and inspected at required viewports.
- [ ] Regression pass completed.

No release is accepted solely because Vercel or GitHub reports success.