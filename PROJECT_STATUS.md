# Nivedge Project Status

Version: 1.0.2 — Gate 4 controlled implementation checkpoint
Date: 2026-09-26

## Gates
- Gate 0 Discovery: PASS.
- Gate 1 Product Specification: CONDITIONAL PASS.
- Gate 2 Design Direction: PASS.
- Gate 3 Architecture: CONDITIONAL PASS.
- Gate 4 Development Foundation: IN PROGRESS.

## Verified Gate 4 foundation
- Request-scoped Supabase SSR refresh plus verified `getClaims()` identity boundary.
- Deny-by-default resource/capability authorization with TOTP/AAL2 high-risk step-up; live confirmation requires fresh TOTP.
- Provider-neutral primary-auth configuration remains intentionally empty until enabled Supabase Auth methods are verified.
- TOTP enrollment/challenge/verification/factor-removal adapters retain transient-secret and explicit-confirmation boundaries.
- Session revocation uses explicit `local`, `others` and `global` scopes without exposing session tokens.
- Empty-by-default expert/opportunity/evidence repositories and composed marketplace read model.
- Controlled `/experts` and `/opportunities` pages plus fail-closed `/experts/[slug]`, `/opportunities/[versionId]` and simulation-only `/opportunities/[versionId]/stress` route contracts.
- Evidence/risk/workflow/trust/compliance/account-security UI primitives are source-guarded against fabricated claims and unsafe execution semantics.
- Broker adapter/policy foundation covers Upstox, Zerodha Kite Connect and DhanHQ Partner constraints without HTTP clients, credentials or production-order activation.
- Broker evidence and execution interfaces are separate; submission acknowledgment is not fill evidence; ambiguous submission must reconcile before retry.
- Paper Follow remains explicitly non-live and requires supplied market-data provenance/methodology before a simulated fill can exist.
- Execution Reality Delta `erd-0.1.0` computes evidence-derived latency, fill, quantity, slippage and cost deltas and fails closed on invalid evidence.
- M001 remains draft-only and is CI-guarded for exact scope, RLS, least privilege, immutable consent and public/private separation.
- M001 has 39 machine-readable positive/negative RLS cases and a non-production rehearsal plan; none are falsely marked executed.

## Latest verified implementation checkpoint
- Commit `3ec438c29223254c5c611b9b0622b529fc0b38c6` — TypeScript 7-compatible Execution Reality Delta test repair.
- Pull-request CI #71: PASS across all invariant checks, ERD behavioral tests, TypeScript, production build and runtime smoke.
- Main CI #72: PASS for the exact merged commit.
- Vercel Git deployment status for the same commit: success.
- Direct Vercel live browser/screenshot verification remains connector-scope blocked and is not claimed.

## Database state and isolation boundary
The Supabase project ref previously recorded for Nivedge, `cnpsvfpcxbrygynihlxs`, is no longer a clean Nivedge baseline. A live re-audit on 2026-09-26 found PlaceAI schema/data/migration artifacts in that project.

Therefore:
- do not apply Nivedge M001 or any Nivedge DDL to `cnpsvfpcxbrygynihlxs`;
- do not modify/delete the existing PlaceAI data while resolving Nivedge;
- keep PlaceAI and Nivedge as separate persistence environments;
- Nivedge database work is blocked until a dedicated Nivedge Supabase project is confirmed or created through the approved ownership/cost process;
- issue #16 tracks this production-blocking isolation requirement.

## Still blocked / deferred
- Nivedge persistence/M001 rehearsal until issue #16 is resolved and a dedicated Nivedge Supabase environment is confirmed.
- Production M001 apply until non-production rehearsal/promotion evidence exists.
- Primary sign-in provider UX until actual enabled Supabase Auth methods are verified/frozen on the correct Nivedge project.
- Real broker credentials, provider HTTP clients and live-order activation until partnership/legal/deployment controls are satisfied.
- Final expert-publication/fee legal structure, market-data redistribution rights, official logo/final legal copy.
- Direct production browser/console/network/screenshot acceptance until Vercel connector scope is authorized.
- `main` remains unprotected on the current private-repository plan; issue #8 tracks this limitation.
