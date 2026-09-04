# M001 Non-Production Rehearsal Plan

Date: 2026-09-04
Status: READY FOR COST/BRANCH AUTHORIZATION — NOT EXECUTED
Target: isolated Supabase development branch only
Production project: `cnpsvfpcxbrygynihlxs` remains untouched

## Purpose
Prove that the M001 identity/legal/expert-compliance tranche is repeatable, least-privilege and RLS-safe before it becomes an executable production migration.

## Entry conditions
- Production baseline remains free of Nivedge application migrations/tables.
- M001 draft passes `check:m001-draft`.
- The 39-case RLS specification passes its source-integrity guard.
- Security/performance advisor baseline is captured.
- A Supabase development branch cost quote is obtained for the assigned organization and the user explicitly accepts that cost before branch creation.

## Rehearsal sequence
1. Create a named development branch only after cost confirmation.
2. Confirm the branch has no production user data copied into it.
3. Apply M001 to the branch using a migration operation; never execute the draft against production during rehearsal.
4. Inventory all created schemas/tables/indexes/policies/grants and compare them with the exact M001 contract.
5. Verify RLS is enabled on every exposed public table.
6. Execute all 39 positive/negative RLS cases with distinct unauthenticated, owner/member/non-member and admin-review contexts as specified.
7. Verify consent evidence cannot be mutated or deleted by the user after insertion.
8. Verify private regulatory identity source records are not directly readable through the public client role.
9. Run Supabase security advisors and performance advisors; triage every finding.
10. Reset the development branch to baseline, reapply M001, and repeat critical schema/RLS checks to prove migration repeatability.
11. Record branch project ref, migration identifier, advisor output, test results, failures/repairs and reset/reapply evidence.
12. Delete the development branch after evidence is preserved unless an active follow-on migration needs the same isolated environment.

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
