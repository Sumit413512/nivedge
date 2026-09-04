# Production Acceptance Checklist v0.1

Gate 8+/final acceptance requires evidence, not intention.

## Product correctness
- [ ] All MVP requirements traced to implementation/tests.
- [ ] No fake experts, returns, testimonials or unsupported regulatory labels.
- [ ] Opportunity versioning/provenance verified.
- [ ] Broker/paper/simulation/regulatory evidence layers remain distinct.
- [ ] Live execution requires the approved user-confirmation flow.

## Data / security
- [ ] Production schema is migration-backed.
- [ ] RLS enabled and tested on every exposed product table.
- [ ] Unauthorized cross-user/cross-organization tests fail safely.
- [ ] Provider secrets never reach browser/logs/analytics.
- [ ] Security advisors/findings resolved or risk-accepted with owner.
- [ ] Backup/restore and incident procedures exercised.

## Compliance/legal
- [ ] Final operating model signed off by qualified owner/counsel.
- [ ] Expert eligibility/content/claims policy approved.
- [ ] Legal pages final and versioned.
- [ ] Grievance/complaint route operational.
- [ ] Broker and market-data contractual rights documented.
- [ ] Applicable privacy/DPDP controls active.

## Reliability
- [ ] Order idempotency and broker reconciliation tested.
- [ ] Provider timeout/unknown/reject/partial-fill cases tested.
- [ ] Kill switches/capability disable paths tested.
- [ ] Monitoring/alerting and on-call ownership defined.

## UX/accessibility
- [ ] Real live mobile, tablet, desktop and wide screenshots audited.
- [ ] Keyboard-only critical flows pass.
- [ ] Screen-reader smoke and zoom/reflow checks pass.
- [ ] Risk/evidence states do not depend on color alone.
- [ ] Loading/empty/error/offline/provider-down states reviewed.

## Performance/SEO
- [ ] Production performance measured.
- [ ] Public launch indexing intentionally enabled only after legal/content readiness.
- [ ] Canonicals/robots/sitemap/private-route controls verified.

## Release decision
Decision must be PASS / CONDITIONAL PASS / FAIL with failed criteria, owner and remediation. CONDITIONAL PASS cannot waive a critical security, authorization, legal trading boundary or unknown execution-integrity defect.