# Core Identity / Compliance Schema Review — v0.1

Status: SOURCE DRAFT ONLY — NOT APPLIED
Date: 2026-09-04

Draft: `supabase/drafts/001_core_identity_compliance.sql`
Target later, if approved: Supabase project `cnpsvfpcxbrygynihlxs`.

## Why this is the first tranche
This tranche avoids broker secrets, money/order state and public performance data. It establishes only the identities and evidence needed to control later product access:
- user profile;
- organisation membership;
- expert organisation/profile;
- regulatory registration source;
- versioned legal documents;
- immutable user-consent records.

## Security properties in the draft
- all client-accessible tables explicitly enable RLS before API grants;
- `anon`/`authenticated` ambient privileges are revoked first;
- profile write privileges are column-limited;
- user ownership uses explicit `(select auth.uid())` predicates;
- policies specify `TO` roles;
- normal users cannot directly create/update organisations, expert compliance state, regulatory registrations, terms or consent evidence;
- consent evidence is read-only to its owner and intended to be written by a validated server action;
- `private` schema is revoked from API roles;
- no broker/token secret fields exist in exposed tables;
- RLS predicate columns have supporting indexes where appropriate.

These choices follow current Supabase guidance: exposed tables require RLS, update access requires compatible SELECT/USING/WITH CHECK behavior, roles should be specified explicitly, user authorization data must not rely on editable user metadata, and protected views should use security-invoker semantics.

## Review findings / changes required before promotion
1. Decide whether research entities and solo RAs need distinct organisation modelling after legal operating-model review (#6).
2. Decide whether consent evidence needs server-generated request ID, terms rendering hash, purpose code and privacy-preserving network/device evidence.
3. Confirm registration number/public identity fields against final compliance workflow.
4. Add a separately reviewed public expert projection only after publication rules are frozen. Do not open the internal compliance source tables to anonymous users.
5. Create database tests for every RLS policy before promotion.
6. Confirm whether the platform will use service-role PostgREST paths or a more narrowly privileged database/server role for administration.

## Promotion gate
The draft must not move into `supabase/migrations/` until items 1–6 have explicit decisions or safe defaults accepted in an ADR.

## Apply-time verification plan
After a future approved migration:
1. inspect created schemas/tables/policies/grants;
2. run Supabase security advisor;
3. run performance advisor;
4. test anon, owner, different authenticated user and server-admin access paths;
5. confirm Data API cannot read the `private` schema;
6. generate TypeScript DB types;
7. record migration identifier and rollback/forward-fix evidence.

## Rollback / forward-fix
Because this is not applied, rollback is currently “delete/revise the draft.” Once production data exists, destructive rollback by dropping identity/compliance tables is forbidden; corrections should use forward migrations unless an explicitly approved backup/restore procedure says otherwise.
