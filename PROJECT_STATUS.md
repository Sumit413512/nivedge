# Nivedge Project Status

Version: 1.0.2 — Gate 4 development foundation active
Date: 2026-09-04

## Gates
- Gate 0 Discovery: PASS.
- Gate 1 Product Specification: CONDITIONAL PASS.
- Gate 2 Design Direction: PASS.
- Gate 3 Architecture: CONDITIONAL PASS.
- Gate 4 Development Foundation: IN PROGRESS.

## Gate 4 verified foundation
- Deterministic npm/CI, product/domain/documentation/Supabase change-control checks.
- Next.js production build and product-shell runtime smoke.
- Request-scoped Supabase SSR session refresh for protected route families using verified `getClaims()` identity and private/no-store response caching.
- Server-side verified identity and resource-aware capability interfaces; no client-supplied role is authoritative.
- Typed public expert, published opportunity and evidence repository boundaries.
- Empty-by-default deterministic in-memory repositories and a non-authoritative marketplace read model for safe component/service development.

## Architecture frozen for development
- Modular monolith/BFF on Next.js with Supabase durable backend and broker adapter boundaries.
- Internal expert compliance data stays separate from eventual public projection.
- Broker credentials remain server-only C4 secrets; exact durable encryption/token design waits for selected provider semantics.
- Live execution uses immutable confirmation, durable intent/idempotency attempts and broker reconciliation; timeout may produce `unknown_reconciling`, never assumed failure/success.
- RLS authorization matrix and staged M001–M008 migration sequence documented.

## M001 SQL review
Core identity/legal/expert-compliance SQL remains draft-only. No persistent production schema apply has been performed.

## Still blocked
Persistent production M001 apply until promotion prerequisites; login method/MFA step-up finalization; database-backed capability resolution; real broker credentials/live execution; final expert-publication rules/regulated fee flow; market-data redistribution; real Vercel browser/screenshot acceptance; final logo/legal copy.
