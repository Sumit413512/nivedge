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
`001_core_identity_compliance.sql` remains a source-only draft. It has **not** been applied to the dedicated development project. No application schema, Auth configuration, runtime environment or deployment secrets were changed during provisioning.

Project selection/provisioning is resolved; [issue #16](https://github.com/Sumit413512/nivedge/issues/16) remains open for the M001 rehearsal, 39 positive/negative RLS cases and controlled activation. Follow the [updated non-production rehearsal plan](../docs/09-testing/08_M001_NONPRODUCTION_REHEARSAL_PLAN.md). An empty healthy project does not establish RLS or production readiness.
