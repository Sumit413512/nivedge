# M001 Non-Production Rehearsal Plan

Updated: 2026-10-19
Status: REHEARSAL EXECUTED — FINAL CANDIDATE REPEATED AND CLEANED UP
Target: NIVEDGE Development `pnnnujpxugsuiqmcatcz`, region `ap-south-1`
Forbidden target: PlaceAI-associated `cnpsvfpcxbrygynihlxs` remains untouched

The original 2026-09-04 plan assumed a paid development branch. The user-selected organization now has a separate NIVEDGE development project with an empty verified baseline. Use that isolated target; do not infer that the older project is a NIVEDGE production environment. See [the preflight evidence](12_NIVEDGE_DEVELOPMENT_PREFLIGHT_2026-10-19.md).

Execution completed on 2026-10-19: all 39 cases passed, the repaired candidate passed two matching setup/test/cleanup cycles, and the empty baseline was restored. See [the rehearsal report](13_M001_DATABASE_REHEARSAL_2026-10-19.md). The procedure below remains the repeatable operator plan; completion does not automatically promote the source migration or enable application persistence.

## Purpose
Prove that the M001 identity/legal/expert-compliance tranche is repeatable, least-privilege and RLS-safe before it becomes an executable production migration.

## Entry conditions
- Reconfirm exact development ref, organization, environment and empty product schema immediately before rehearsal.
- M001 draft passes `check:m001-draft`.
- The 39-case RLS specification passes its source-integrity guard.
- Security/performance advisor baseline is captured.
- Convert the 39 specified cases into an executable harness with deterministic test-only identities/fixtures, actual anon/owner/member/non-member/privileged contexts, expected assertions and cleanup evidence. The JSON specification alone is not executed coverage.
- No new paid branch is required by this plan. If a paid branch/add-on is separately proposed, obtain its quoted-cost approval before creating it.

## Rehearsal sequence
1. Reconfirm the dedicated development target and capture schema, migration and advisor baselines.
2. Review the exact M001 SQL, grants, RLS and harness together. Confirm no production/PlaceAI user data is used.
3. Run syntax/transaction rehearsal in the isolated development environment; an explicit rollback-based dry run must not promote the source draft or create production migration state. Apply a reviewed non-production migration only when the harness and promotion prerequisites are ready.
4. Inventory all created schemas/tables/indexes/policies/grants and compare them with the exact M001 contract.
5. Verify RLS is enabled on every exposed public table.
6. Execute all 39 positive/negative RLS cases with distinct unauthenticated, owner/member/non-member and admin-review contexts as specified.
7. Verify consent evidence cannot be mutated or deleted by the user after insertion.
8. Verify private regulatory identity source records are not directly readable through the public client role.
9. Run Supabase security advisors and performance advisors; triage every finding.
10. Prove repeatability using a second isolated rollback-based dry run or reviewed removal/reapplication of only rehearsal-owned objects. Never blindly reset a project or touch managed Auth/Storage or PlaceAI data.
11. Record exact target ref, SQL/migration/harness identity, advisor output, all case results, failures/repairs and repeatability/cleanup evidence.
12. Preserve the dedicated development project for follow-on work. Fixture cleanup must be explicit and verified; it does not authorize deleting the project.

## Promotion criteria
M001 may move from `supabase/drafts/` to an executable migration only after:
- all 39 RLS cases pass;
- advisor findings are resolved or explicitly accepted with rationale;
- reset/reapply succeeds;
- table/policy/grant inventory matches the reviewed contract;
- no broker secret/order/execution scope has leaked into M001;
- rollback/recovery evidence is recorded.

Promotion to an executable source migration is still not permission to apply to production. Production promotion is a separate gate.

## Stop conditions
Stop and repair rather than promote if there is any unexpected public grant, missing RLS, mutable consent evidence, cross-organization leakage, private regulatory-source exposure, migration drift, destructive baseline effect or unresolved high/critical advisor finding.
