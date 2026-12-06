# Production Acceptance Checklist v0.2

Last updated: 2026-12-01

Gate 8+/final acceptance requires evidence tied to the actual production environment, not intention or development parity.

## Environment designation
- [ ] Vercel production-hosting candidate explicitly approved as the production target.
- [ ] Pre-launch Vercel protection state and automatic domain-assignment controls reviewed before public activation.
- [ ] Exact custom-domain deployment SHA selected through an explicit reviewed promotion/assignment step rather than an unreviewed Git push.
- [ ] Production Auth/persistence project explicitly designated and proven isolated from development and PlaceAI.
- [ ] Production secret custody/rotation ownership defined.
- [ ] Production backup/restore capability and rollback method exercised.
- [ ] Development/preview evidence is not being substituted for production evidence.

## Product correctness
- [ ] All launch/MVP requirements traced to implementation/tests.
- [ ] No fake experts, returns, testimonials or unsupported regulatory labels.
- [ ] Opportunity versioning/provenance verified.
- [ ] Broker/paper/simulation/regulatory evidence layers remain distinct.
- [ ] Live execution, if included in the approved launch scope, uses explicit user confirmation and all required safety permits.

## Data / security
- [ ] Production schema is migration-backed.
- [ ] RLS enabled and tested on every exposed product table.
- [ ] Unauthorized cross-user/cross-organization tests fail safely.
- [ ] Provider secrets never reach browser/logs/analytics.
- [ ] Security/advisor findings resolved or risk-accepted with owner.
- [ ] Backup/restore, maintenance containment and incident procedures exercised.
- [ ] GitHub release-branch/main protection requirements are satisfied or explicitly accepted by the authorized owner; critical bypass risk is not silently waived.

## Compliance/legal
- [ ] Final operating model signed off by qualified owner/counsel.
- [ ] Expert eligibility/content/claims policy approved.
- [ ] Legal pages final and versioned.
- [ ] Grievance/complaint route operational.
- [ ] Broker/API and market-data contractual rights documented.
- [ ] Applicable privacy/DPDP controls active.

## Reliability
- [ ] Order idempotency/reconciliation tested for every enabled live provider path.
- [ ] Provider timeout/unknown/reject/partial-fill cases tested.
- [ ] Kill switches/capability disable paths tested.
- [ ] Monitoring/alerting and on-call ownership defined.
- [ ] Production maintenance/containment behavior verified without masking unknown broker state.

## UX/accessibility
- [ ] Real production mobile, tablet, desktop and wide screenshots audited.
- [ ] Keyboard-only critical flows pass.
- [ ] Screen-reader smoke and zoom/reflow checks pass.
- [ ] Risk/evidence states do not depend on color alone.
- [ ] Loading/empty/error/offline/provider-down states reviewed.

## Performance / SEO
- [ ] Production performance measured under an approved representative workload.
- [ ] Development CI performance-smoke numbers are not used as production capacity/SLA evidence.
- [ ] Public launch indexing intentionally enabled only after legal/content readiness.
- [ ] `nivedge.net` apex and `www` redirect, TLS, HSTS, canonicals/robots/sitemap/private-route controls verified against the canonical production domain.
- [ ] Vercel deployment protection is narrowed/removed for the public custom domain only after all critical acceptance items pass.

## Release decision
Decision must be PASS / CONDITIONAL PASS / FAIL with failed criteria, owner and remediation.

CONDITIONAL PASS cannot waive a critical authorization/security defect, unresolved legal trading boundary, missing provider/data right, unknown execution-integrity defect or unaccepted production environment.
