# M001 Promotion Readiness — 2026-09-04

Status: PRE-PROMOTION / PRODUCTION UNTOUCHED

## Scope
M001 remains the identity, legal-consent and internal expert-compliance tranche only: profiles, organizations/memberships, internal expert profiles, regulatory registration source, versioned legal documents and append-only user consent. It contains no broker credentials, broker order/fill data, opportunities, execution intents or performance claims.

## Live Supabase baseline observed before promotion
Assigned project: `cnpsvfpcxbrygynihlxs`.

Read-only inspection on 2026-09-04 found:
- migration history: empty;
- application tables in `public`, `private` and `audit`: none;
- security advisor findings: none;
- performance advisor findings: none.

This establishes a clean pre-M001 baseline. No persistent DDL was executed during this inspection.

## Source controls now required
`supabase/drafts/001_core_identity_compliance.sql` remains explicitly non-executable and cannot appear in `supabase/migrations` while the existing change-control gate is closed.

CI additionally enforces M001-specific invariants:
- exact seven-table tranche scope;
- RLS enabled on every exposed table;
- ambient anon/authenticated privileges revoked before explicit grants;
- anonymous access limited to active/effective legal versions;
- profile and consent mutations remain column-limited and owner-bound;
- user consent remains append-only to normal API roles;
- no `SECURITY DEFINER` helper is introduced silently;
- no broker, opportunity, execution or performance tables enter M001;
- internal regulatory records retain a warning against direct public-directory exposure.

## Remaining promotion prerequisites
1. Execute SQL syntax/transaction rehearsal in an isolated or non-production database.
2. Apply M001 to a Supabase development branch or other non-production project.
3. Run negative/positive RLS tests for anon, owner, cross-user and privileged server paths.
4. Inspect grants, policies, triggers and indexes after apply.
5. Run Supabase security and performance advisors after apply.
6. Generate database types and verify application compatibility.
7. Record rollback/forward-fix plan and migration checksum.
8. Only then convert the reviewed draft into a timestamped executable migration and consider production apply.

## Current decision
Production apply remains blocked. The next database action should be a non-production branch/apply, not direct production mutation.
