# Nivedge Project Status

Version: 1.0.15 — Gate 4 provider-execution readiness checkpoint
Date: 2026-09-28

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
- Paper Follow remains explicitly non-live and requires supplied market-data provenance/methodology before a simulated fill can exist; runtime evidence validation rejects non-finite/non-positive price or quantity values and malformed timezone-aware ISO 8601 timestamps, including impossible calendar/clock values.
- Execution Reality Delta `erd-0.1.0` computes evidence-derived latency, fill, quantity, slippage and cost deltas and fails closed on invalid evidence.
- M001 remains draft-only and is CI-guarded for exact scope, RLS, least privilege, immutable consent and public/private separation.
- M001 has 39 machine-readable positive/negative RLS cases and a non-production rehearsal plan; none are falsely marked executed.
- Nivedge runtime configuration rejects the known PlaceAI Supabase project ref `cnpsvfpcxbrygynihlxs`; CI executes positive/negative isolation tests so browser, server and proxy clients fail closed on that project.
- Supabase endpoints must now be clean HTTPS origins: credentials, service paths, query strings and fragments are rejected while clean custom-domain origins remain supported.
- Application site URLs are treated as security-sensitive origins: credentials/path/query/fragment are rejected and HTTPS is required outside localhost/loopback development.
- High-risk AAL2/TOTP step-up policy now has executable behavior coverage for all freshness windows, exact cutoffs, clock-skew tolerance, latest-method semantics and typed failures.
- Broker submission receipts are discriminated: acknowledged receipts require provider order identity, while `unknown_reconciling` can safely exist without it.
- Broker reconciliation no longer requires a provider order ID; it can start from durable local submission evidence and resolve only to `matched`, `still_unknown` or `conflict`.
- Canonical instrument/order construction now fails closed at runtime: instrument identity is normalized, markets/sides/order/product types are allowlisted, quantity must be a positive safe integer, and market/limit/stop price-field semantics are enforced before provider-specific pre-trade checks.
- Execution intent lifecycle now has executable domain transitions: new intents start at draft version 1, review preparation revalidates the order, edits invalidate review and increment the draft version, confirmation binds exact user/intent/version, and confirmation is single-use before submission.
- Submission attempts now have a durable domain model with deterministic versioned idempotency references, exact intent/user/broker/draft binding, one-way `prepared -> dispatched` semantics, broker-command derivation from the durable order snapshot, authoritative acknowledgement/rejection outcomes, and non-retry-safe `unknown_reconciling` recovery.
- Reconciliation outcomes now apply through the domain: `still_unknown` and `conflict` remain non-retry-safe, reconciliation timestamps are monotonic, conflicts retain candidate provider-order evidence, matched outcomes require consistent provider identity plus a normalized broker state, and matched rejection requires a reason.
- Live-execution kill controls are executable and resource-bound: global/provider/account/opportunity controls must all be enabled and bind the exact intent/provider/connection/opportunity.
- Provider-neutral pre-trade safety is now executable: final dispatch checks exact published/live/unexpired opportunity state, active broker/order-place capability, current market-state/reference evidence, configured quantity/notional/price-deviation limits, exact risk acknowledgement, and policy-driven margin evidence without inventing broker-specific lot/tick/price-band rules.
- The durable `prepared -> dispatched` transition now requires three permits at the same dispatch timestamp — kill-control, provider-neutral pre-trade safety, and provider-execution readiness — and persists their evidence before a broker command can exist.
- Execution intent validity now remains enforced through the final outbound boundary: pre-trade returns `execution_intent_expired` at the exact expiry cutoff, durable dispatch requires `createdAt <= dispatchedAt < expiresAt`, and broker-command reconstruction rejects persisted post-expiry dispatch evidence.
- Broker connection freshness is now policy-enforced: active status alone is insufficient; missing/stale/future-dated successful-sync evidence fails closed, the allowed permit carries the sync timestamp + maximum permitted age, and durable dispatch/broker-command reconstruction independently revalidate that freshness proof.
- Provider execution readiness is now a third independent dispatch permit: live provider access must be explicitly approved, required server-side credentials must be configured, and provider static-IP requirements must be proven from dispatch-time environment evidence. The durable attempt retains policy/environment/static-IP proof and broker-command reconstruction revalidates it.
- Dependency coherence is CI-enforced: exact pins, manifest/lock parity, React/ReactDOM pairing, React type-line compatibility and Supabase SSR peer compatibility.
- Current pinned runtime stack includes Next.js 16.3.6, `@supabase/ssr` 0.12.7 and `@supabase/supabase-js` 2.117.1.
- Production runtime smoke verifies the complete approved header baseline, including `Permissions-Policy`, HSTS and suppression of `X-Powered-By`.

## Latest verified implementation checkpoint
- Commit `c178615593c76c600bc23ad022ffe8bc2431fa2a` — provider-execution readiness enforcement with live-access, server-credential and registered-static-IP proof required before durable dispatch.
- Main CI #154: PASS across deterministic install, dependency coherence, architecture/security/domain guards, canonical-order behavior, execution-confirmation lifecycle behavior, submission idempotency/recovery behavior, reconciliation application behavior, execution kill-control behavior, pre-trade safety/intent-expiry/broker-freshness behavior, provider-execution readiness behavior, executable step-up behavior, broker checks, Paper Follow regression behavior, environment/project isolation, ERD tests, TypeScript, production build and runtime smoke.
- Vercel did not create a deployment for this commit because the project hit its build-rate limit (`Deployment rate limited — retry in 24 hours`); this is recorded separately from the successful source/build/runtime CI verdict.
- Preceding checkpoints: live-execution kill controls `15d02b9763ecf642e84d1a75c86554962aedec9b` (CI #137); pre-trade safety `219d89fe4a5abe32adaf1c80c11e6a862f218aa2` (CI #141); execution-intent expiry `bf14f567ee3e260d66f4767f46c5eab75c7f99b7` (CI #145); broker-connection freshness `52a4c7b971d6dd42a1499934b66bedd1facaddb2` (CI #150).
- Direct Vercel live browser/screenshot verification remains connector-scope blocked. The latest implementation commit additionally has no fresh Vercel deployment because of the platform build-rate limit.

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
