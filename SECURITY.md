# Nivedge Security Policy — Gate 4 Development Foundation

Last updated: 2026-09-27

Nivedge has a deployed public application shell, but Gate 4 is still in progress. Persistence, primary sign-in UX, production broker clients and live-order execution are not approved for activation yet. Security work is not considered complete until the relevant behavior is verified by executable checks and, where applicable, live-environment acceptance.

## Permanent controls
- Never commit credentials, tokens, private keys or live `.env` values.
- Never expose Supabase secret/service-role credentials or broker credentials to browser code.
- Treat every `NEXT_PUBLIC_*` value as browser-visible and validate security-sensitive public URLs centrally.
- Verify identity server-side from signed claims; do not trust client-supplied roles or editable user metadata for authorization.
- Authorization is deny-by-default and resource/capability specific.
- High-risk actions require the approved AAL2/TOTP step-up policy at the server authorization boundary.
- Client-accessible user data requires reviewed RLS plus object/user/tenant authorization; authentication alone is not authorization.
- Database DDL is migration-controlled and must be rehearsed outside production before promotion.
- Broker submission acknowledgement is not fill evidence; ambiguous submission must reconcile before retry.
- Live-order execution remains explicit-confirmation only and must retain idempotency/reconciliation controls.
- Dependencies stay exact-pinned with lockfile parity and CI-enforced compatibility checks.
- Security-relevant response headers and production runtime behavior are verified by smoke tests.
- PlaceAI and Nivedge remain isolated products. Nivedge must never connect to or mutate the PlaceAI Supabase project.

## Current hard blocks
- Supabase project ref `cnpsvfpcxbrygynihlxs` contains PlaceAI artifacts and is explicitly rejected by Nivedge runtime configuration.
- No Nivedge M001/DDL may run until a dedicated Nivedge Supabase project is confirmed and re-audited.
- Primary sign-in methods remain unconfigured until the dedicated Nivedge Auth environment is verified.
- Real broker credentials, provider HTTP clients and live-order activation remain disabled until legal/commercial/deployment gates are satisfied.
- Direct browser/console/network/screenshot production acceptance remains blocked until the Vercel connector is authorized for the project/team.
- `main` remains unprotected under the current repository-plan/tooling state; deterministic CI is a compensating control, not an equivalent replacement for branch protection.

## Verification expectations
A security fix must preserve or add executable evidence appropriate to the risk. Current required checks include deterministic install, secret checks, dependency coherence, auth/domain/broker/paper-follow invariants, project/environment isolation, TypeScript, production build and runtime smoke.

Dated audit files are historical evidence. Current security decisions should be read from this policy, the living security plan, project status/control ledger, and the relevant current architecture documents.
