# Gate 4 Current Checkpoint

Date: 2026-09-04
Status: IN PROGRESS — controlled implementation foundation
Verified source checkpoint: `547638380733d9b76bad7309ab14c5adfb1396d6`
Verification: GitHub Actions CI #55 completed successfully; Vercel commit status is `success`.

## What is actually implemented

### Identity and authorization
- Supabase SSR session refresh is request-scoped.
- Server identity resolves cryptographically verified claims and does not use `getSession()` as an authorization source.
- Capability authorization defaults to deny and resolves resource permission before high-risk step-up prompting.
- TOTP/AAL2 step-up rules exist for high-risk MVP actions, including live execution confirmation.
- TOTP enrollment/challenge/verification is wrapped behind a narrow browser boundary; enrollment QR/secret material is transient and must not be logged or persisted as Nivedge application data.

### Database change control
- Production Supabase application schema remains untouched.
- M001 is still a draft SQL tranche rather than an executable migration.
- CI enforces M001 exact table/scope expectations, RLS, least privilege, consent immutability and public/private separation.
- A 39-case positive/negative RLS test matrix exists and is explicitly marked unexecuted.
- The required next database action is a non-production rehearsal, not direct production apply.

### Domain and read models
- Evidence layers remain distinct between broker-derived, regulatory, paper, simulation and insufficient evidence.
- Published opportunity versions are immutable references.
- Expert/opportunity/evidence repository boundaries exist with empty-by-default in-memory implementations.
- No placeholder experts or hard-coded trading opportunities are used to make the product look populated.

### Product UI foundation
Implemented isolated primitives include:
- qualified `EvidenceTag`;
- methodology-aware metrics;
- risk and stale-data blocks;
- broker `unknown/reconciling` status;
- opportunity version header;
- masked broker connection card;
- non-submitting execution-intent review ticket;
- non-prechecked version-bound consent;
- registration identity;
- evidence coverage;
- stress scenario table;
- public-safe compliance status;
- audit event timeline.

### Page-level integration
- `/experts` now explains directory admission controls, qualified evidence language and the required expert-profile contract. The directory intentionally remains empty until eligible records exist.
- `/opportunities` consumes the controlled published-opportunity repository, documents publication/execution separation and intentionally remains empty until eligible published versions exist.
- Primary navigation exposes Experts, Opportunities, Verification, Methodology and Security.

## What is not implemented or not accepted yet
- No persistent Nivedge application tables have been promoted to Supabase production.
- No real broker connector is enabled.
- No broker password, token or credential is stored in browser code.
- No automatic/discretionary live execution is enabled.
- No final legal/compliance sign-off exists for the production operating model or public performance claims.
- No final logo/brand palette has been applied.
- Direct live visual/browser acceptance remains blocked by Vercel connector scope even though Vercel deployment statuses succeed.
- `main` is not platform-protected; issue #8 tracks GitHub plan/ruleset limitations.

## Promotion rule
Gate 4 must not be called complete merely because source builds. Promotion requires the controlled implementation slices to pass CI, database migration/RLS rehearsal where applicable, security/access negative tests, and live acceptance once external platform access is available.
