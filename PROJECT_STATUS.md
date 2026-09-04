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

## M001 SQL review
Core identity/legal/expert-compliance SQL remains draft-only. Gate 3 revision removes routine service-role dependency for user consent and permits owner-only append to an active terms version while retaining no update/delete path.

## Gate 4 work allowed
Automated testing, auth/session foundation, safe domain repositories/fixtures, component implementation and migration testing/promotion preparation for M001.

## Still blocked
Persistent production M001 apply until promotion prerequisites; all real broker credentials/live execution; final expert-publication rules/regulated fee flow; market-data redistribution; real Vercel browser/screenshot acceptance; final logo/legal copy.