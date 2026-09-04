# Nivedge Project Control Ledger

Last updated: 2026-09-04 (Asia/Kolkata)

| Field | Current state |
|---|---|
| Project | Nivedge |
| Current Phase | Gate 4 — Development Foundation |
| Current Iteration | Auth security + fail-closed marketplace detail + broker adapter-policy checkpoint |
| Gate 0 | PASS |
| Gate 1 | CONDITIONAL PASS |
| Gate 2 | PASS |
| Gate 3 | CONDITIONAL PASS — external legal/broker conditions carried |
| Gate 4 | IN PROGRESS |
| Repository | Private `Sumit413512/nivedge`, `main` |
| Latest verified checkpoint | `22d345e48eb34ad3e31bc0a7648e4d22a06d71fa` — CI #61 PASS, Vercel status success |
| Vercel | Canonical deployment; Git status succeeds; direct live browser/screenshot inspection remains connector-scope blocked |
| Supabase | Assigned healthy production project; zero application migrations applied and zero dev branches; M001 draft-only with 39-case RLS plan |
| Gmail | Human/business operations only; transactional provider TBD |
| Cloudflare | Excluded by project decision |
| Logo | Official asset pending; semantic design slots preserved |

## Frozen architecture invariants
- modular monolith at MVP scale with typed domain/adapters;
- server-only broker/application secrets;
- broker/paper/simulation/regulatory evidence separation;
- immutable published opportunity versions;
- capability/resource authorization plus RLS defense in depth;
- explicit-confirmation live order intent with fresh TOTP/AAL2 step-up;
- durable idempotency/submission attempts/unknown reconciliation state;
- staged migration sequence; live execution tables are late-gated;
- broker submission acknowledgment is not execution/fill proof.

## Gate 4 completed foundation
- verified-claims SSR auth/session boundary, provider-neutral primary-auth gate, TOTP factor lifecycle and scoped session revocation;
- deny-by-default resource capability authorization;
- M001 exact-scope/RLS/least-privilege/consent/public-private source controls and 39-case rehearsal specification;
- empty-by-default composed marketplace repositories;
- controlled expert/opportunity indexes and fail-closed Evidence Passport/opportunity/stress routes;
- evidence, methodology, risk, broker state, registration, coverage, stress, compliance, audit, consent, account-security and execution-review UI primitives;
- current broker integration policy catalog and separate evidence/execution adapter contracts for Upstox, Zerodha Kite Connect and DhanHQ Partner without live clients or credentials;
- CI verifies foundation, secrets, product gate, migration control, M001 scope/RLS plan, domain/auth/read-model/design/broker invariants, TypeScript, production build and runtime smoke.

## Gate 4 next work
1. Obtain Supabase branch cost quote/explicit user confirmation, then rehearse M001 only on an isolated development branch.
2. Execute all 39 RLS cases, advisors and reset/reapply proof; repair before any M001 promotion.
3. Replace preview in-memory repositories with durable Supabase adapters only after persistent schema gates pass.
4. Freeze and verify actual primary Supabase Auth provider configuration before exposing sign-in UX.
5. Implement provider-specific broker clients only after approval/credential/deployment/static-IP requirements are met; live execution remains disabled until later gates.
6. Restore direct Vercel live browser/screenshot acceptance once connector scope is authorized.

## External production blockers
Issues #2, #6, #7 and #8 remain active. Branch/ruleset enforcement on this private repo remains unavailable under the current GitHub plan/tooling state.
