# Nivedge Project Control Ledger

Last updated: 2026-09-04 (Asia/Kolkata)

| Field | Current state |
|---|---|
| Project | Nivedge |
| Current Phase | Gate 2 — Design Direction |
| Current Iteration | 0.8.0 — product specification accepted conditionally; design completion |
| Classification | India-first broker-connected trading intelligence / regulated expert marketplace |
| Authoritative Purpose | Verify execution-derived evidence and let traders discover, compare, stress-test, paper-follow and selectively execute opportunities through their own brokers |
| Primary Users | Traders; permitted/regulated experts/research entities; internal compliance/ops |
| Gate 0 | PASS |
| Gate 1 | CONDITIONAL PASS — external legal/broker conditions carried forward |
| Gate 2 | IN PROGRESS |
| Repository | Private `Sumit413512/nivedge`, `main` |
| CI | Deterministic `npm ci`; product/secret/Supabase change-control/type/build/runtime smoke checks |
| Deployment | Vercel only; Git deployment statuses success |
| Live Vercel QA | BLOCKED by connector authorization to team scope |
| Database/Auth | Supabase project assigned/healthy; product DDL remains draft-only and unapplied |
| Email | Gmail human/business ops; transactional provider/sender domain TBD |
| Cloudflare | Explicitly excluded |
| Logo | Official asset not supplied; temporary text wordmark only |
| Live execution policy | Explicit user confirmation per live order in MVP; no discretionary auto-follow |
| Evidence policy | Broker provenance, paper/simulation and regulatory verification are distinct layers |
| Custody | Nivedge does not hold client trading funds/securities under current charter |

## Open high-risk decisions
1. Final Indian legal entity/SEBI operating and registration model.
2. Classification of Nivedge rankings/intelligence and expert publication rules.
3. Production broker approvals and detailed execution/API/algo obligations.
4. Market-data entitlement and redistribution rights.
5. Final regulated fee/subscription flow.
6. Auth/MFA choices and production transactional email provider.

## Active external issues
- #2 Vercel live production inspection scope.
- #6 SEBI legal operating model/execution boundary.
- #7 Broker agreements, market data and Vercel integration scope.

## Change-control rules
- No secret exposure.
- No production DDL until migration gate advances after review/testing.
- No live broker execution until legal/provider prerequisites pass.
- No fake expert/performance/testimonial data.
- No 'SEBI/PaRRVA verified' claim without actual qualifying verification.
- No final completion without live production evidence and post-deploy repair/regression cycle.