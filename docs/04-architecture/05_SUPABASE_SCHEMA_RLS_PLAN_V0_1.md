# Nivedge Supabase Schema / RLS Plan — v0.1

Status: DESIGN ONLY — no DDL applied.

## Schemas
### `public`
Client-accessible application tables with RLS enabled.

### `private`
Server-only connector secrets/raw restricted evidence/internal material. No grants to `anon`/`authenticated`; not exposed through client APIs.

### optional `audit`
Append-oriented audit/security records, server/compliance read only. Final schema placement depends on Supabase API exposure configuration.

## RLS invariants
- RLS enabled before any public-schema user data is exposed.
- No policy grants access merely because `auth.role()='authenticated'`.
- User private records use `(select auth.uid()) = user_id` or verified organization membership.
- Expert organization data uses membership + capability checks.
- Public expert fields come from explicitly approved projection/table/view, not the internal compliance record.
- Compliance/admin mutations happen through server-side authorization with restricted database grants.
- UPDATE policies include appropriate SELECT/USING/WITH CHECK semantics.
- Exposed views use security-invoker behavior where applicable.

## Example policy intent
`broker_connections`: owner SELECT; owner can request disconnect through server action; direct client token fields do not exist.

`broker_orders/trades/fills`: owner SELECT only; inserts/updates server integration only.

`opportunity_versions`: public/gated SELECT based on publication/entitlement; expert-org draft SELECT; published versions immutable to client updates.

`user_consents`: owner SELECT/INSERT through controlled flow; historical consent rows immutable.

`audit_events`: no normal client access.

## Migration discipline
- every schema change is migration-file-first;
- migration includes grants/RLS/policies/indexes/comments;
- after migration run Supabase security and performance advisors;
- test authorized and unauthorized paths;
- generate/update TypeScript database types;
- maintain rollback/forward-fix plan.
