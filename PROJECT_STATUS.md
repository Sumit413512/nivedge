# Nivedge Project Status

Version: 1.0.0 — Gate 3 conditional pass / Gate 4 active
Date: 2026-09-04

## Gates
- Gate 0 Discovery: PASS.
- Gate 1 Product Specification: CONDITIONAL PASS.
- Gate 2 Design Direction: PASS.
- Gate 3 Architecture: **CONDITIONAL PASS**.
- Gate 4 Development Foundation: IN PROGRESS.

## Architecture frozen for development
- Modular monolith/BFF on Next.js with Supabase durable backend and broker adapter boundaries.
- Explicit domain modules for identity/legal/expert/opportunity/evidence/analytics/paper/live execution/audit.
- Internal expert compliance data stays separate from eventual public projection.
- Broker credentials are server-only C4 secrets; exact durable encryption/token design waits for selected provider semantics.
- Live execution uses immutable confirmation, durable intent/idempotency attempts and broker reconciliation; timeout can produce `unknown_reconciling`, never assumed failure/success.
- RLS authorization matrix and staged M001–M008 migration sequence documented.

## Gate 4 foundation completed so far
- Supabase SSR request-scoped session refresh and verified `getClaims()` identity boundary.
- Signed AAL/AMR identity evidence is preserved for authorization decisions.
- TOTP/AAL2 step-up policy is frozen for high-risk MVP actions; live execution confirmation requires TOTP within 5 minutes.
- Capability authorization now has a deny-all safe default and a server orchestrator that resolves resource authorization before step-up prompting.
- Repository interfaces plus empty-by-default expert/opportunity/evidence read-model foundation.
- CI invariants prevent synthetic marketplace evidence from becoming production truth.
- M001 source contract is CI-guarded for exact tranche scope, RLS, least privilege, consent immutability and public/private separation.
- M001 now has a machine-readable positive/negative RLS test specification covering all seven tranche resources. It is intentionally not marked executed until a non-production database exists.

## M001 promotion state
Core identity/legal/expert-compliance SQL remains draft-only. Read-only inspection of the assigned Supabase project found zero application migrations and zero application tables in `public`, `private` or `audit`; baseline security and performance advisors returned no findings. Production remains untouched.

Next required database step is isolated/non-production M001 rehearsal and RLS negative testing. Direct production apply is not authorized yet.

## Gate 4 work allowed
Automated testing, safe auth/session and domain repository development, component implementation, migration rehearsal/promotion preparation, TOTP enrollment/challenge implementation behind non-production controls, and non-production M001 validation.

## Still blocked
Persistent production M001 apply until promotion prerequisites; all real broker credentials/live execution; final expert-publication rules/regulated fee flow; market-data redistribution; final logo/legal copy. Production browser/screenshot acceptance remains a later deployment-quality gate. GitHub/Vercel deployment status can succeed while direct Vercel connector-based live fetch remains unavailable, so deployment status is not treated as full live QA.
