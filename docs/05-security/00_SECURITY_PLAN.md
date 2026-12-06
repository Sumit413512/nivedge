# Nivedge Security Plan — Gate 4 Baseline

Last updated: 2026-12-01

## Permanent controls
- No secrets, access tokens, private keys or provider credential material are committed or surfaced in client bundles.
- `NEXT_PUBLIC_*` contains browser-safe values only; security-sensitive public URLs are validated and canonicalized centrally.
- Supabase secret/service-role credentials are server-only and introduced only for specifically reviewed privileged workflows.
- Every exposed product table requires reviewed RLS before client access.
- Authorization is object/tenant/user specific; authentication alone is not authorization.
- Server-side input validation and output minimization apply to sensitive APIs.
- Security-invoker views or equivalent access controls are preferred.
- No public `SECURITY DEFINER` functions without explicit review, restricted execution grants and internal authorization checks.
- Dependency versions are exact-pinned; lockfile/manifest parity and compatibility are enforced in CI.
- Production mutations require impact analysis, rollback/forward-fix planning and verification.
- PlaceAI and NIVEDGE data, Supabase projects, deployments and secrets remain isolated.

## Implemented Gate 4 controls
- Request-scoped Supabase SSR handling with server identity based on verified signed claims rather than trusting `getSession()`.
- Deny-by-default capability authorization with resource-aware interfaces.
- AAL2/TOTP step-up rules for high-risk capabilities, including bounded freshness windows.
- Customer Auth lifecycle rehearsals exercise OTP/session handling and browser registration/sign-in against isolated disposable local infrastructure.
- Known PlaceAI Supabase project ref `cnpsvfpcxbrygynihlxs` is blocked at runtime and by CI isolation checks.
- Dedicated NIVEDGE Development project `pnnnujpxugsuiqmcatcz` in `ap-south-1` is the approved development persistence/Auth environment. Its existence does not designate a production environment.
- Supabase URLs are restricted to clean HTTPS origins; credentials, paths, query strings and fragments are rejected while valid custom-domain origins remain supported.
- Application site URLs are security-sensitive origins; HTTPS is required outside localhost/loopback development and credentials/path/query/fragment are rejected.
- Exact dependency pins, React/ReactDOM pairing, React type compatibility and Supabase SSR/client peer compatibility are enforced by CI.
- Production-mode runtime smoke verifies approved response headers, minimal health contract, fail-closed dynamic routes and framework-header suppression.
- Fail-closed maintenance mode blocks protected unsafe mutations before normal Auth/database handling while preserving safe reads and liveness; malformed non-empty activation values also fail closed.
- A coarse Cloudflare edge request-budget hook exists for selected private development surfaces but is explicitly disabled by tracked stable/preview configuration until entitlement, bindings, thresholds and monitoring are separately approved.
- Development production-runtime performance smoke is a regression guard only. It does not establish production capacity, geographic latency, provider latency or SLA.
- Cloudflare Workers is the verified current development and PR-preview hosting path.
- Vercel is the protected pre-launch host for the acquired `nivedge.net` domain and the current production-hosting candidate. Deployment protection covers all targets; automatic preview/custom-domain promotion is disabled. This is containment, not production acceptance.
- M001 and subsequent reviewed development migrations have been exercised only under NIVEDGE-specific change control; production migration acceptance remains separate.
- Broker evidence, execution and paper-follow domains remain separated; no live provider HTTP submission path, licensed production market feed or production broker credential is activated.
- Durable option-contract identity is carried through the paper lifecycle where stored, and exact Paper Trades filtering never infers legacy identity from symbols or URL state.
- Public Trust & Account Safety surfaces explicitly state current live-feed, broker, execution and paper-only boundaries instead of presenting unavailable capabilities as active.

## Verification gates

For every security-sensitive source change:
1. deterministic install must succeed;
2. relevant source/behavior guards must pass;
3. TypeScript and production build must pass;
4. production-mode runtime smoke must pass when runtime behavior can be affected;
5. maintenance/security boundary tests must pass when request handling or mutation controls change;
6. Cloudflare Preview must pass for changes covered by the preview workflow;
7. the stable Cloudflare Development deployment must pass on merged `main` when the development workflow is triggered;
8. isolated product/browser acceptance is required for path-scoped product/Auth/database changes before making claims that depend on real browser behavior;
9. evidence must be tied to the exact source SHA; preview/development success is not production acceptance.

For every future database DDL change:
1. use only an approved NIVEDGE non-production environment;
2. review migration scope and rollback/forward-fix plan;
3. inspect RLS, grants, views/functions and authorized/unauthorized cases;
4. run applicable Supabase security/performance advisors;
5. execute the documented RLS/rehearsal matrix;
6. preserve PlaceAI/NIVEDGE isolation;
7. promote to a production environment only after that production environment is explicitly designated and the gate is explicitly satisfied.

## Current state and blockers

The PlaceAI-associated Supabase ref `cnpsvfpcxbrygynihlxs` remains forbidden for NIVEDGE. Existing PlaceAI data must not be modified as part of NIVEDGE work.

Dedicated NIVEDGE Development `pnnnujpxugsuiqmcatcz` is now the isolated development environment and has reviewed development migration/Auth/paper/restricted-runtime evidence. That supersedes the older statement that NIVEDGE had no dedicated development project.

Cloudflare Workers remains the verified development/preview hosting path. Vercel is now explicitly selected only as the protected pre-launch custom-domain host and production-hosting candidate under ADR-008; final production acceptance is still blocked.

The remaining production blockers are not missing development infrastructure. They are the unresolved release gates: qualified legal/compliance operating-model approval, licensed market-data and approved broker/API rights, explicit production hosting/environment acceptance, GitHub `main` protection/ruleset, and explicit production Auth/persistence/migration/RLS/secret/recovery acceptance.

## Threat-model status

The product threat model is active at `docs/05-security/03_THREAT_MODEL_V0_1.md`. Re-run it when adding a broker, new auth method, payment flow, auto/algo execution, public API, mobile app, new admin role, new market-data source, new sensitive-data store, or materially changing the production deployment/security boundary.

Historical dated security audits remain evidence of their original checkpoints and are not rewritten to represent the current state.
