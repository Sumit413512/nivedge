# Nivedge Supabase Change Control

The dedicated **NIVEDGE Development** project is `pnnnujpxugsuiqmcatcz`, in **Sumit413512's Org**, region `ap-south-1` (Mumbai). Its identity and empty development baseline were verified on 2026-10-19. See [the preflight record](../docs/09-testing/12_NIVEDGE_DEVELOPMENT_PREFLIGHT_2026-10-19.md).

The older project `cnpsvfpcxbrygynihlxs` contains PlaceAI artifacts and is forbidden for NIVEDGE schema, Auth, runtime or persistence work. Do not modify its data to resolve NIVEDGE isolation.

## Directory policy
- `supabase/drafts/` — reviewed-in-source SQL that is **not executable migration state** and must not be applied automatically.
- `supabase/migrations/` — only Gate-approved migrations that are intended to be applied in order.

A draft may move to `migrations/` only after:
1. architecture/requirement trace is current;
2. schema, grants and RLS are reviewed together;
3. unauthorized/authorized access cases are specified;
4. data-classification and retention impact is reviewed;
5. forward-fix/rollback strategy is documented;
6. production impact is understood;
7. secrets/privileged data are kept outside exposed schemas;
8. post-apply Supabase security + performance advisors are scheduled.

## Current status

Updated 2026-10-20: M001 is promoted to an exact executable development migration and applied to `pnnnujpxugsuiqmcatcz`, with generated types and compile-time application compatibility passing. The archived draft and rehearsal evidence remain immutable references. Six comment-only local baseline markers account for the completed remote rehearsal receipts. See [the promotion record](../docs/09-testing/14_M001_DEVELOPMENT_PROMOTION_2026-10-20.md). The historical rehearsal cleanup status below describes the prior checkpoint; the development schema is now present, with no fixture data. Production application and application Auth/persistence activation remain gated.
`001_core_identity_compliance.sql` remains outside executable source migration state. It was temporarily applied only to the dedicated development project for the authorized rehearsal, then explicitly removed. All 39 cases passed; the repaired candidate completed two matching setup/test/cleanup cycles. The project is back to zero product objects and Auth users, with six development setup/cleanup receipts retained. See [the execution report](../docs/09-testing/13_M001_DATABASE_REHEARSAL_2026-10-19.md).

Project selection and database rehearsal are resolved; [issue #16](https://github.com/Sumit413512/nivedge/issues/16) remains open for migration promotion and controlled application activation. Auth configuration, runtime environment and deployment secrets remain unchanged. Follow the [updated non-production rehearsal plan](../docs/09-testing/08_M001_NONPRODUCTION_REHEARSAL_PLAN.md). Database-role evidence does not establish HTTP Auth or production readiness.
