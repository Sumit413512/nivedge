# Supabase Migration Sequence v0.1

Migrations are promoted incrementally. A later tranche cannot be applied simply because an earlier draft exists.

## M001 — Identity / legal / expert compliance foundation
Profiles, organizations/memberships, internal expert profiles, regulatory registration source, versioned legal documents, immutable user consent. No broker credentials/orders/performance. Candidate draft exists.

Promotion prerequisites: SQL/RLS review, syntax rehearsal, anon/owner/cross-user policy tests, non-production apply where available, Supabase advisors after apply.

## M002 — Audit / capability foundation
Server-controlled capabilities/review/audit-event schema, request/correlation metadata and compliance decision history. Avoid broad JWT-only authorization.

## M003 — Broker connection metadata and evidence ingestion envelope
Connection metadata/capabilities/token status references; raw credential material remains outside exposed schema. Provider event staging/dedup/reconciliation identifiers. Requires first broker capability/credential design approval.

## M004 — Opportunity/version/provenance
Opportunity root, immutable versions, lifecycle/disclosures, evidence source/version mapping. Public projection only after eligibility/content rules.

## M005 — Analytics/stress + public evidence projections
Calculation methodology/version/output records and security-invoker/public projection. Requires display/legal policy for performance dimensions.

## M006 — Paper portfolio
Paper follows/virtual positions/fills/assumption versions. Strict paper labels and owner RLS.

## M007 — Live execution
Execution intents, immutable confirmation snapshot, submission attempts, provider order references, fills and reconciliation events. Requires legal operating model + broker production path + provider-specific idempotency/security review.

## M008 — Grievance/operations extensions
Complaints, workflow tasks, takedown/suspension evidence, retention/legal hold where required.

## Promotion workflow
Draft -> architecture/security review -> test SQL -> timestamped migration -> non-production apply -> RLS/negative tests -> advisors -> application compatibility test -> backup/repair plan -> production apply -> schema/grant/policy inspection -> runtime regression.

## Compatibility rule
Prefer expand/migrate/contract: introduce compatible schema first, deploy code that understands both states when required, migrate/backfill, then remove obsolete schema in a later reviewed change.