# Core Identity / Compliance Schema Review — v0.2

Status: SOURCE DRAFT ONLY — NOT APPLIED
Date: 2026-09-04
Draft: `supabase/drafts/001_core_identity_compliance.sql`
Target after promotion: assigned Supabase project `cnpsvfpcxbrygynihlxs`.

## Scope
Only user profiles, organization membership envelope, internal expert/regulatory source, versioned legal documents and append-only consent evidence. No broker credentials, broker account/order/fill state, opportunity performance or public expert projection.

## Gate 3 changes
- Routine user consent no longer requires a service-role write. `authenticated` receives column-limited INSERT, with RLS requiring `user_id=auth.uid()` and an active/effective legal version.
- Consent context JSON was removed from tranche 1 to minimize unnecessary personal/device data; only controlled `accepted_via='web'` remains.
- Consent remains immutable to normal API roles: no UPDATE/DELETE grants/policies.
- Internal expert/regulatory tables remain non-anonymous; eventual public directory is a separate reviewed projection.
- Organization envelope is a software ownership construct, not an assertion that every expert is legally an incorporated entity. Final eligibility semantics remain configurable after legal review.

## Security properties
All exposed tables enable RLS before grants; ambient anon/auth privileges are revoked; policies name roles and ownership; profile writes are column-limited; `private` schema/helper function is unavailable to API roles; policy predicate columns have supporting indexes; broker secrets are absent.

## Remaining promotion prerequisites
1. SQL syntax/transaction rehearsal.
2. RLS tests for anon, owner, different authenticated user and service/admin path.
3. Review cross-table RLS query behavior/performance.
4. Decide how approved admin/compliance writes are implemented (service role vs narrower privileged server path) before real admin features.
5. Apply to non-production first where possible, then run Supabase security/performance advisors.

## Safe limitation
This tranche may be promoted independently of final broker integration because it stores no brokerage credential/order data. It still must not be persistently applied to production until the migration promotion process is explicitly advanced.