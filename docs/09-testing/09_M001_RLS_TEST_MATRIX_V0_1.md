# M001 RLS Test Matrix v0.1

Date: 2026-09-04; execution evidence updated 2026-10-19
Status: EXECUTED IN DEDICATED DEVELOPMENT — 39/39 CASES PASSED
Source of machine-readable cases: `supabase/tests/m001_rls_cases.json`.

## Purpose
Before M001 can become an executable migration, Nivedge must prove both positive access and negative isolation across the exact identity/legal/expert-compliance tranche. Passing SQL syntax is insufficient; cross-user denial and mutation denial are release criteria.

## Principals
- `anon`: no authenticated user.
- `owner`: authenticated user A acting on records owned by user A.
- `cross_user`: authenticated user B acting on user A records.
- `organization_member`: authenticated user who has an M001 membership in the target organization.
- `authenticated_nonmember`: signed-in user with no membership in the target organization.
- `authenticated`: ordinary API role without a qualifying ownership/member policy.
- privileged server/service path: seven positive controls passed during the non-production rehearsal; its existence must not weaken normal-role RLS.

## Required resource coverage
### Profiles
Anonymous and cross-user reads/writes must fail. Owner read/insert and `display_name` update may succeed. Owner delete must fail because M001 exposes no normal delete path.

### Organization memberships
Only the user’s own membership rows are readable under M001. Direct ordinary-role membership mutations must fail. Expert-admin organization-wide membership management is deliberately deferred to a reviewed server/capability path rather than silently granted here.

### Organizations
Anonymous/nonmember reads fail. A member may read the organization reached through their membership. Direct ordinary-role organization mutation fails.

### Internal expert profiles and regulatory registrations
These are internal compliance sources, not a public directory. Anonymous and unrelated-user access fails; organization members may read their own organization’s records. Ordinary authenticated mutation fails.

### Legal terms
Only `active` terms with `effective_at <= now()` are visible to anon/authenticated users. Draft and future-active versions remain hidden. Legal authoring is not exposed to ordinary authenticated users.

### User consents
An owner may read their own rows and append one acceptance for an active/effective legal version. Cross-user insertion, draft/future-term insertion, duplicate insertion, update and delete must fail. This is the critical append-only evidence property.

## Execution protocol after a non-production database exists
1. Apply a reviewed M001 candidate only to the isolated development database.
2. Create deterministic test identities A and B plus one controlled organization/member relationship.
3. Seed legal-term states: draft, future-active and current-active.
4. Execute every case in `m001_rls_cases.json` through the relevant API role/JWT context, not only as database owner.
5. Record observed allow/deny, SQLSTATE/API status and sanitized diagnostic evidence.
6. Fail promotion on any unexpected allow, any owner false-negative affecting required workflow, or any bypass caused by grants/view/function ownership.
7. Inspect grants, policies, triggers, indexes and schema exposure after tests.
8. Run Supabase security and performance advisors after the non-production apply.
9. Generate database types and run application compatibility checks.
10. Record migration checksum, forward-fix and rollback plan before production consideration.

## Current evidence boundary
All 39 cases executed successfully in the dedicated NIVEDGE Development project `pnnnujpxugsuiqmcatcz`. The final repaired draft passed two identical complete setup/test/cleanup cycles: 49 matrix assertions and 17 additional controls per cycle. See [the execution evidence and limitations](13_M001_DATABASE_REHEARSAL_2026-10-19.md). Production remains untouched. The database has been restored to its empty product baseline; source migration promotion and application Auth/API integration remain separate work.
