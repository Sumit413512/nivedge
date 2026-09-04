# Nivedge Project Control Ledger

Last updated: 2026-09-04 (Asia/Kolkata)

| Field | Current state |
|---|---|
| Project | Nivedge |
| Current Phase | Gate 4 — Development Foundation |
| Current Iteration | Gate 4 security, trust UI and controlled marketplace checkpoint |
| Gate 0 | PASS |
| Gate 1 | CONDITIONAL PASS |
| Gate 2 | PASS |
| Gate 3 | CONDITIONAL PASS — external legal/broker conditions carried |
| Gate 4 | IN PROGRESS |
| Repository | Private `Sumit413512/nivedge`, `main` |
| Latest checkpoint commit | `547638380733d9b76bad7309ab14c5adfb1396d6` — CI #55 green, Vercel status success |
| Vercel | Canonical deployment; commit statuses succeed; direct live browser/screenshot inspection remains blocked by connector scope |
| Supabase | Assigned healthy project; zero application migrations remain applied; M001 is draft-only with 39-case RLS rehearsal specification |
| Gmail | Human/business operations only; transactional provider TBD |
| Cloudflare | Excluded by project decision |
| Logo | Official asset pending; semantic design slots preserved |

## Frozen architecture invariants
- modular monolith at MVP scale with typed domain/adapters;
- server-only broker credentials;
- broker/paper/simulation/regulatory evidence separation;
- immutable published opportunity versions;
- capability/resource authorization plus RLS defense in depth;
- explicit-confirmation live order intent;
- durable idempotency/submission attempts/unknown reconciliation state;
- staged migration sequence; live execution tables are late-gated.

## Gate 4 completed foundation
- request-scoped Supabase SSR auth and verified-claims identity boundary;
- deny-by-default capability authorization with resource checks before high-risk step-up;
- TOTP/AAL2 step-up policy and safe enrollment/challenge/verification browser boundary;
- M001 exact-scope/RLS/least-privilege/consent/public-private source contract guarded in CI;
- machine-readable 39-case M001 RLS positive/negative test specification, intentionally unexecuted until non-production DB exists;
- empty-by-default expert/opportunity/evidence read-model repositories;
- evidence, methodology, risk, broker state, registration, coverage, stress, compliance, audit, consent and execution-review UI primitives;
- controlled `/experts` marketplace page with no fictional experts or fabricated performance;
- controlled `/opportunities` marketplace page backed by the published-opportunity repository and no synthetic trading calls;
- CI verifies foundation, secrets, product gate, migration change control, M001 scope/RLS plan, domain invariants, docs, auth, read models, design semantics, TypeScript, production build and runtime smoke.

## Gate 4 next work
1. Rehearse M001 on an isolated Supabase development branch and execute the 39-case RLS matrix after explicit branch/cost authorization.
2. Replace empty in-memory marketplace repositories with durable Supabase adapters only after M001 is rehearsed and promoted through change control.
3. Implement account/authentication UX around the already-frozen verified-claims and TOTP boundaries.
4. Continue page-level product integration for expert evidence passports, opportunity detail/stress, broker connection and execution-review surfaces without enabling automatic live execution.
5. Restore direct Vercel live-browser/screenshot acceptance once connector scope allows it.

## External production blockers
Issues #2, #6, #7 and #8 remain active. Issue #8 tracks unavailable private-repository branch/ruleset enforcement on the current GitHub plan.
