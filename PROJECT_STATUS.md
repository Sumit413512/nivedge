# Nivedge Project Status

Version: 1.0.0 — Gate 3 conditional pass / Gate 4 active
Date: 2026-09-04

## Gates
- Gate 0 Discovery: PASS.
- Gate 1 Product Specification: CONDITIONAL PASS.
- Gate 2 Design Direction: PASS.
- Gate 3 Architecture: **CONDITIONAL PASS**.
- Gate 4 Development Foundation: IN PROGRESS.

## Gate 4 foundation completed so far
- Supabase SSR request-scoped session refresh and verified `getClaims()` identity boundary.
- Signed AAL/AMR identity evidence is preserved for authorization decisions.
- TOTP/AAL2 step-up policy is frozen for high-risk MVP actions; live execution confirmation requires TOTP within 5 minutes.
- TOTP enrollment/challenge/verification now has a narrow browser adapter; enrollment secrets are explicitly transient and are not application data.
- Capability authorization has a deny-all safe default and resolves resource authorization before step-up prompting.
- Repository interfaces plus empty-by-default expert/opportunity/evidence read-model foundation.
- M001 source contract is CI-guarded for exact tranche scope, RLS, least privilege, consent immutability and public/private separation.
- M001 has a machine-readable 39-case positive/negative RLS test specification. It is intentionally not marked executed until a non-production database exists.

## M001 promotion state
Core identity/legal/expert-compliance SQL remains draft-only. Read-only inspection of the assigned Supabase project found zero application migrations and zero application tables in `public`, `private` or `audit`; baseline security and performance advisors returned no findings. Production remains untouched.

Next required database step is isolated/non-production M001 rehearsal and RLS negative testing. Direct production apply is not authorized yet.

## Infrastructure hardening
- GitHub/Vercel deployment status checks are operating.
- `main` is currently unprotected. GitHub ruleset discovery reports the current private repository needs a plan upgrade (or public visibility) for that ruleset feature. Nivedge remains private; GitHub issue #8 tracks the hardening dependency.
- Direct Vercel connector live-browser fetch remains scope-blocked, so deployment status is not treated as full live QA.

## Still blocked
Persistent production M001 apply until non-production promotion prerequisites; all real broker credentials/live execution; final expert-publication rules/regulated fee flow; market-data redistribution; final logo/legal copy; real production browser/screenshot acceptance.
