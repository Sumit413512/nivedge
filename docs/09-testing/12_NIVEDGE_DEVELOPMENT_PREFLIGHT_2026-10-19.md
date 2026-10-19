# NIVEDGE development backend preflight

Date: 2026-10-19
Scope: dedicated non-production project provisioning and read-only preflight
Result: PASS for project selection/isolation baseline; M001 rehearsal and runtime activation remain pending.

## Authorized target

- Project name: NIVEDGE Development
- Project ref: `pnnnujpxugsuiqmcatcz`
- Organization: Sumit413512's Org (`eozsadswklquykxkviia`), explicitly selected by the user
- Organization plan observed: Free
- Region: `ap-south-1` (Mumbai)
- Created at: `2026-10-19T11:48:21.939077Z`
- Status: `ACTIVE_HEALTHY`
- PostgreSQL version observed: `17.11.0.003`
- [Project dashboard](https://supabase.com/dashboard/project/pnnnujpxugsuiqmcatcz)

The Supabase connector created the project in the selected Free organization without requesting a paid-cost confirmation. No paid plan/add-on upgrade was requested.

## Read-only checks performed

| Check | Observed result |
|---|---|
| Project details | Exact ref/name/organization/region matched; healthy |
| Product schema tables (`public`, `private`, `audit`) | Empty table list |
| Migration history | Empty |
| Database security advisors | Empty findings list |
| Database performance advisors | Empty findings list |

These observations describe an empty project, not tested application authorization. Supabase-managed Auth/Storage structures are outside the empty-product-schema claim. No user records or PlaceAI data were queried.

## Isolation and activation boundary

The old `cnpsvfpcxbrygynihlxs` project remains forbidden for NIVEDGE. Its earlier clean-baseline records are historical and were superseded by the PlaceAI contamination finding.

Provisioning did not apply M001 or any product schema, enable a NIVEDGE Auth method, retrieve application keys, change runtime/deployment secrets, mount persistence, connect market data or enable trading. Paper Trades remains `persistence_unavailable / environment_unverified`.

## Next gate

Follow [the M001 rehearsal plan](08_M001_NONPRODUCTION_REHEARSAL_PLAN.md): review SQL/grants/RLS, build the executable 39-case harness, run isolated non-production rehearsal, inspect policies/grants/advisors, prove repeatability and record cleanup. [Issue #16](https://github.com/Sumit413512/nivedge/issues/16) stays open until rehearsal and controlled activation criteria are satisfied. Production promotion remains separate.
