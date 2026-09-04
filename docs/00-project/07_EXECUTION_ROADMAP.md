# Nivedge Execution Roadmap

## Phase 0 — Discovery [IN PROGRESS]
Complete cross-source audit, correct ledger, resolve product-definition input and live-site access. Gate 0 cannot pass until purpose/users/JTBD are authoritative.

## Gate 1 — Product specification
Create Project Charter, Product Vision, PRD, actors/personas, JTBD, user journeys, feature inventory, MVP/post-MVP scope, functional/NFR acceptance criteria, market/compliance/data classifications.

## Gate 2 — Design direction
Freeze IA/navigation/page/screen inventories, Figma-ready responsive flows, design tokens, component behavior, content model, empty/loading/error states and accessibility annotations.

## Gate 3 — Architecture
Freeze system/data/auth/API/email/deployment/observability architecture; create ADRs; define Supabase schema/RLS/storage and environment contracts.

## Gate 4 — Development foundation
Commit lockfile, lint/type/build/test setup, env validation, auth/session boundaries, migration workflow, CI protections, preview deployment and observability baseline.

## Gate 5 — Feature build
Implement only traced requirements. No speculative pages or metrics.

## Gate 6 — Security + QA
RLS/advisors, authorization tests, input validation, dependency/secret checks, accessibility, responsive, performance and regression suites.

## Gate 7 — Production deployment
Use Vercel production with rollback path and secure environment separation.

## Gates 8–9 — Live verification + repair
Open real site; test routes/flows; console/network/runtime logs; mobile/tablet/desktop/wide screenshots; severity triage; repair root causes; regression; redeploy; reverify.

## Gate 10 — Acceptance/handover
Only after requirements trace, security, accessibility, responsive QA, tests, live screenshots, regression and documentation are evidence-complete.