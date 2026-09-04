# Nivedge Project Control Ledger

Last updated: 2026-09-04 (Asia/Kolkata)

| Field | Current state |
|---|---|
| Project | Nivedge |
| Current Phase | Gate 1 — Product Specification |
| Current Iteration | 0.7.0 — product definition + regulatory architecture |
| Classification | Existing engineering foundation + newly defined product |
| Authoritative Purpose | India-first broker-connected trading intelligence and expert marketplace using broker execution evidence |
| Primary Users | Traders with Indian broker accounts; regulated experts/research entities; internal compliance/ops |
| Primary Trader JTBD | Discover, compare, stress-test, paper-follow and selectively execute evidence-backed opportunities |
| Primary Expert JTBD | Publish compliant opportunities and build a trustworthy evidence-backed track record from execution provenance |
| Repository | Private `Sumit413512/nivedge`, `main` |
| Deployment | Vercel only |
| Database/Auth | Assigned Supabase project; product schema/auth flows not yet migrated |
| Email | Gmail for human ops; transactional provider TBD |
| Logo | Not supplied — temporary wordmark only |
| Gate 0 | PASS WITH OPEN legal/commercial details recorded |
| Gate 1 | IN PROGRESS |
| Live Vercel QA | BLOCKED by connector team-scope 403 |
| Compliance posture | India/SEBI-first; RA/PaRRVA/retail-algo/data/privacy/cyber controls are architecture inputs |
| Product execution policy | User-confirmed broker execution only in MVP; no discretionary auto-follow |
| Funds/custody | Nivedge must not take custody of client trading funds/securities |

## Current high-risk decisions requiring evidence before implementation
1. Legal operating model and exact SEBI registrations/licences.
2. Rules governing Nivedge's own ranking/intelligence outputs versus expert research outputs.
3. Production broker commercial/technical agreements.
4. Market-data licence and redistribution permissions.
5. Final monetization/fee-flow architecture.
6. Authentication/MFA UX and supported broker set.

## Evidence discipline
No page may say “SEBI verified performance” unless that exact claim is supported by the permitted regulatory verification mechanism. “Broker verified” means provenance from connected broker execution data only. Simulation/backtest/paper results must be visually and semantically separated from live executed results.
