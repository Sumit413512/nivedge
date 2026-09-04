# Nivedge Project Control Ledger

Last updated: 2026-09-04 (Asia/Kolkata)

| Field | Current state |
|---|---|
| Project | Nivedge |
| Current Phase | Gate 3 — Architecture Review |
| Current Iteration | 0.9.0 — design direction accepted |
| Product | India-first broker-connected trading intelligence / expert marketplace |
| Gate 0 | PASS |
| Gate 1 | CONDITIONAL PASS — legal/broker conditions carried |
| Gate 2 | PASS |
| Gate 3 | IN PROGRESS |
| Repository | Private `Sumit413512/nivedge`, `main` |
| Deployment | Vercel only; Cloudflare excluded |
| Live Vercel QA | BLOCKED by connector team-scope authorization |
| Supabase | Assigned healthy project; product SQL remains draft-only/unapplied |
| Gmail | Human/business ops; transactional provider TBD |
| Logo | User will supply official asset later; temporary text wordmark |
| Execution policy | Explicit user confirmation per live order in MVP; no discretionary auto-follow |
| Evidence policy | Broker, paper/simulation and regulatory verification remain distinct |

## Gate-3 review focus
- freeze modular system boundaries without overcommitting to unresolved provider contracts;
- validate data model, authz, broker token isolation, opportunity/evidence immutability and execution reconciliation;
- define migration sequence and test strategy before promoting SQL;
- determine which architecture decisions can PASS despite external legal/broker conditions and which implementation remains blocked.

## External production blockers
GitHub issues #2, #6 and #7: Vercel live access, Indian legal operating model, broker/market-data approvals.

## Permanent controls
No secret exposure; no fake proof; no product DDL until migration gate; no live broker orders until approved legal/provider path; no final completion without live production evidence.