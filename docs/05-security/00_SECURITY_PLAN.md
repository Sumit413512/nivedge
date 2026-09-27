# Nivedge Security Plan — Gate 4 Baseline

Last updated: 2026-09-27

## Permanent controls
- No secrets/tokens/private keys committed or surfaced in client bundles.
- `NEXT_PUBLIC_*` contains browser-safe values only; security-sensitive public URLs are validated and canonicalized centrally.
- Supabase secret/service-role credentials are server-only and introduced only for a specifically reviewed privileged workflow.
- Every exposed product table requires reviewed RLS before client access.
- Authorization is object/tenant/user specific; authentication alone is not authorization.
- Server-side input validation and output minimization apply to sensitive APIs.
- Security-invoker views or equivalent access controls are preferred.
- No public `SECURITY DEFINER` functions without explicit review, restricted execution grants and internal authorization checks.
- Dependency versions are exact-pinned; lockfile/manifest parity and compatibility are enforced in CI.
- Production mutations require impact analysis, rollback/forward-fix planning and verification.
- PlaceAI/Nivedge data, Supabase projects and deployment decisions remain isolated.

## Implemented Gate 4 controls
- Request-scoped Supabase SSR handling with server identity based on verified signed claims rather than trusting `getSession()`.
- Deny-by-default capability authorization with resource-aware interfaces.
- AAL2/TOTP step-up rules for high-risk capabilities, including bounded freshness windows.
- Provider-neutral primary-auth configuration kept empty until the actual dedicated Nivedge Auth environment is verified.
- Transient TOTP enrollment material, explicit-confirmation factor removal and scoped session revocation.
- Known PlaceAI Supabase project ref `cnpsvfpcxbrygynihlxs` blocked at runtime.
- Supabase URL restricted to a clean HTTPS origin; credentials, paths, query strings and fragments are rejected while valid custom-domain origins remain supported.
- Application site URL restricted to a clean origin; HTTPS is required outside localhost/loopback development.
- Exact dependency pins, React/ReactDOM pairing, React type-line compatibility and Supabase SSR/client peer compatibility enforced by CI.
- Production runtime smoke verifies approved response headers, health-contract minimization, fail-closed dynamic routes and framework-header suppression.
- M001 remains draft-only with exact-scope/RLS/least-privilege/consent guards and a 39-case non-production RLS rehearsal specification.
- Broker evidence, execution and paper-follow domains remain separated; no live provider HTTP clients or credentials are activated.

## Verification gates
For every security-sensitive source change:
1. deterministic install must succeed;
2. relevant source/behavior guards must pass;
3. TypeScript and production build must pass;
4. production runtime smoke must pass when runtime behavior can be affected;
5. Vercel Git deployment status must be checked for the exact revision when deployed;
6. direct browser/network/log/screenshot acceptance is required before claims that depend on live-environment behavior.

For every future database DDL change:
1. use an approved non-production Nivedge environment;
2. review migration scope and rollback/forward-fix plan;
3. inspect RLS, grants, views/functions and authorized/unauthorized cases;
4. run Supabase security/performance advisors;
5. execute the documented RLS matrix and reset/reapply evidence;
6. promote only after the gate is explicitly satisfied.

## Current state and blockers
The Supabase project previously recorded for Nivedge, `cnpsvfpcxbrygynihlxs`, was re-audited on 2026-09-26 and contains PlaceAI schema/data/migration artifacts. It is not an eligible Nivedge persistence environment. No Nivedge DDL may be applied there, and existing PlaceAI data must not be modified as part of Nivedge recovery.

A dedicated Nivedge Supabase project is required before M001 rehearsal, durable repositories or production auth-provider activation. Direct Vercel live acceptance is also still blocked by connector project/team authorization even though Git deployment statuses succeed.

## Threat-model status
The product threat model is active at `docs/05-security/03_THREAT_MODEL_V0_1.md`. Re-run it when adding a broker, new auth method, payment flow, auto/algo execution, public API, mobile app, new admin role, new market-data source or new sensitive-data store.

Historical dated security audits remain evidence of their original checkpoints and are not rewritten to represent the current state.
