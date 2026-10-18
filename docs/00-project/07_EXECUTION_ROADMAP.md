# Nivedge Execution Roadmap

Current state: Gate 4 development foundation is in progress. Read [the working checkpoint](CURRENT_WORKING_CHECKPOINT.md) for the exact verified commit and remaining blockers. Later gates are not accepted merely because a development deployment passes.

## Phase 0 — Discovery [PASS]
The authoritative product definition and discovery gate are accepted. Dated discovery audits retain their original historical findings.

## Gate 1 — Product specification [CONDITIONAL PASS]
Create Project Charter, Product Vision, PRD, actors/personas, JTBD, user journeys, feature inventory, MVP/post-MVP scope, functional/NFR acceptance criteria, market/compliance/data classifications.

## Gate 2 — Design direction [PASS]
Freeze IA/navigation/page/screen inventories, Figma-ready responsive flows, design tokens, component behavior, content model, empty/loading/error states and accessibility annotations.

## Gate 3 — Architecture [CONDITIONAL PASS]
Freeze system/data/auth/API/email/deployment/observability architecture; create ADRs; define Supabase schema/RLS/storage and environment contracts.

## Gate 4 — Development foundation [IN PROGRESS]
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
