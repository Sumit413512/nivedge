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
- [ ] Deployment target and environment classification are explicit; development evidence is not labelled production.
- [ ] Stable Cloudflare development deploy, when applicable, is tied to the reviewed SHA and captures the pre-deploy active version as a rollback candidate.
- [ ] Post-deploy Cloudflare history confirms a new active 100% version and retention of the immediately previous rollback target; no automatic rollback is performed.
- [ ] Any production deployment is tied to an explicitly approved production target/SHA and has a separately approved rollback procedure.
- [ ] Database migration ordering and data/binding compatibility are compatible with application deployment and any intended rollback target.

## Live verification
- [ ] Real production routes opened.
- [ ] `/healthz` verified.
- [ ] Console/network/runtime errors checked.
- [ ] Critical API/provider paths checked.
- [ ] Screenshots captured and inspected at required viewports.
- [ ] Regression pass completed.

No release is accepted solely because a hosting provider or GitHub reports success. Development rollback-target evidence is not production rollback acceptance.