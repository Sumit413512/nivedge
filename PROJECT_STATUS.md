# Nivedge Project Status

Version: 1.0.4 — Gate 4 dependency and runtime-hardening checkpoint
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
- A provider-neutral Account Security manager now composes assurance refresh, TOTP enrollment/verification, explicit-confirmation factor removal and scoped session revocation; it remains deliberately unmounted until the dedicated Nivedge Auth environment is verified.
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
- Nivedge runtime configuration rejects the known PlaceAI Supabase project ref `cnpsvfpcxbrygynihlxs`; CI executes positive/negative isolation tests so browser, server and proxy clients fail closed on that project.
- Supabase endpoints must now be clean HTTPS origins: credentials, service paths, query strings and fragments are rejected while clean custom-domain origins remain supported.
- Dependency coherence is CI-enforced: exact pins, manifest/lock parity, React/ReactDOM pairing, React type-line compatibility and Supabase SSR peer compatibility.
- Current pinned runtime stack includes Next.js 16.3.6, `@supabase/ssr` 0.12.7 and `@supabase/supabase-js` 2.117.1.
- Production runtime smoke verifies the complete approved header baseline, including `Permissions-Policy`, HSTS and suppression of `X-Powered-By`.

## Latest verified implementation checkpoint
- Commit `bf7726fe67ea243e70c1346a80bddda9c6c5b12d` — completed production security-header runtime smoke coverage.
- Main CI #101: PASS across deterministic install, dependency coherence, architecture/security/domain guards, project isolation, ERD tests, TypeScript, production build and runtime smoke.
- Vercel Git deployment status for the same commit: success.
- Preceding hardening checkpoints: Next.js 16.3.6 security patch `4962f91e35a64101b655495c4e3535880406cb0a`; coordinated Supabase dependencies `3359c5a6ac5b288afb04e83a7360cf792a462542`; dependency coherence guard `be322aeaf351dfcfab55f0c37d5ced897ebb3c3b`; Supabase origin boundary `09585553587fbfebd50cd41c1dba2e254e44e40a`.
- Direct Vercel live browser/screenshot verification was re-tested on 2026-09-26 and remains connector-scope blocked: the connection exposes zero authorized teams and live fetch is denied. No visual-QA claim is made.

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
