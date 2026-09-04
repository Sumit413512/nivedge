# Nivedge Project Control Ledger

Last updated: 2026-09-04 (Asia/Kolkata)

| Field | Current state |
|---|---|
| Project | Nivedge |
| Current Phase | Gate 4 — Development Foundation |
| Current Iteration | 1.0.0 architecture accepted conditionally |
| Gate 0 | PASS |
| Gate 1 | CONDITIONAL PASS |
| Gate 2 | PASS |
| Gate 3 | CONDITIONAL PASS — external legal/broker conditions carried |
| Gate 4 | IN PROGRESS |
| Repository | Private `Sumit413512/nivedge`, `main` |
| Vercel | Canonical deployment; Git statuses succeed; direct live inspection blocked by connector scope |
| Supabase | Assigned healthy project; M001 draft revised but not persistently applied |
| Gmail | Human/business ops only; transactional provider TBD |
| Cloudflare | Excluded |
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

## Gate 4 immediate work
Strengthen automated tests, create implementation-safe auth/session shell, repository interfaces/fixtures, database migration test path and product UI component foundation without introducing fake production data or live broker secrets.

## External production blockers
Issues #2, #6, #7 remain active.