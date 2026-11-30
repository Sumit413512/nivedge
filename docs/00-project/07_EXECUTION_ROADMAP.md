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
Use the explicitly approved production hosting target with rollback and secure environment separation. The current verified development path is Cloudflare Workers; Vercel references are historical/optional and do not define the production target by themselves.

## Gates 8–9 — Live verification + repair
Open the actual approved deployment; test routes/flows, Auth boundaries, console/network/runtime logs and mobile/tablet/desktop/wide behavior; severity-triage findings; repair root causes; run regression; redeploy and reverify. Development Worker acceptance does not itself constitute production acceptance.

## Gate 10 — Acceptance/handover
Only after requirements trace, security, accessibility, responsive QA, tests, live screenshots, regression and documentation are evidence-complete.
