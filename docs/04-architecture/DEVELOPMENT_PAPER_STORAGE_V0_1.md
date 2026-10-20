# Development paper storage v0.1

Date: 2026-10-20. Status: implemented and applied only in dedicated NIVEDGE Development; release verification recorded in the PR.

## Scope and migration dependencies

The first durable vertical slice supports saved paper plans, explicit cancellation/expiry and append-only journal notes. It adds the specific M002 capability/audit and M004 immutable source-version dependencies needed for this M006 subset. It does not mark those full tranches complete. M003 broker metadata and M005 performance projections are independent dependencies of later broker/analytics workflows, not prerequisites for saving a paper plan. Their gates remain intact.

Five private tables hold expiring development access grants, immutable source versions, owner-scoped paper records with independent trade/journal revisions, historical mutation receipts and audit events. The source version binds opportunity/version/expert identity to a stored canonical setup snapshot. Expert identity references the M001 compliance foundation. There is no public publication/source-ingestion API; real source acceptance and legal eligibility are still pending. Disposable test sources are labelled fixture-only and removed after acceptance.

This intentionally does not implement the complete PaperTradingRepository lifecycle: prepare/open/close and fills, paper accounts/balances, portfolio pagination and mounted Paper Trades controls remain pending. Current mounted routes retain their previous persistence gate. Only the controlled `/api/development/paper` endpoint uses this storage.

## Access boundary

All five private tables enable RLS. No anon/authenticated/service-role table DML or SELECT grants exist. Explicit owner read policies on records/receipts/audit supplement the ACL; grant/source tables have explicit false read policies. Private schema remains unexposed through the Data API, verified by the rejected Accept-Profile request.

Two public SECURITY INVOKER wrappers call narrow private SECURITY DEFINER routines. This is a deliberate privileged transaction boundary, not a remedy for missing client grants. It avoids granting arbitrary table writes or distributing a privileged backend key. Every entry routine calls the private identity/capability check: derive auth.uid(), read the current Auth user, require non-anonymous identity and exact boolean server-controlled approval, then lock/check a nonexpired database access grant. A stale approval JWT or expired grant cannot preserve access. Caller owner IDs are never accepted. The routines use fixed empty search_path, fully qualified relations, no dynamic SQL and explicitly revoked default PUBLIC/anon execution. There is no general-purpose privileged JSON writer.

The database owner deliberately remains the privileged function executor. RLS policies alone are not the enforcement mechanism inside those functions; explicit identity filtering and whitelisted operations enforce ownership there. Real role, direct RPC and cross-user tests cover that boundary. Reassess this design before production or expanding the exposed operations.

## Atomic writes and retry rules

One RPC statement commits the record/journal change, historical receipt and audit event. Any error aborts all of them. The rehearsal deliberately collides with an audit key after the other writes and verifies that no partial record or receipt survives.

Transaction advisory locks acquire owner/mutation identity first, then owner/request identity. A row lock and expected revision prevent lost updates. Hash collisions only serialize unrelated work. Concurrent tests require exactly one applied change; identical mutation retries return the original result, while different mutations using a stale revision return conflict. No automatic retry silently overwrites state.

The database computes a SHA-256 fingerprint of operation, request, expected revision and details using canonical JSONB text. Callers must retain the entire request body, including expiry and expected revision, for an exact retry. Reusing a mutation ID with changed details returns mutation_mismatch. Historical receipts retain their original trading/journal snapshot even after later changes. Trade and journal revisions are independent, although writes serialize on the same request row. Append adds exactly one new note; existing notes cannot be edited through the API. The database grants no direct UPDATE/DELETE access.

Create derives the instrument/setup from a server-provisioned source version and owner/timestamps from the database. It accepts only side, positive integral quantity, expiry and optional limit price. It creates a draft with no position. Cancel/expire accept no arbitrary state fields. Notes use approved kinds, ASCII entry identifiers and a 4000 UTF-8-byte limit; Unicode whitespace is normalized consistently with JavaScript. Total stored request/context size is bounded. No quote, fill, P&L or execution-mode override is accepted.

## HTTP contract

GET `/api/development/paper?requestId=<uuid>` returns one owned record or404. POST accepts `{operation,requestId,mutationId,expectedRevision,details}`. Creation uses expectedRevision:null; the typed public RPC uses zero as its create-only sentinel and converts it to private SQL NULL. Other operations require a positive safe revision.

The route requires the exact development config, verifies Auth.getUser(), checks trusted approval, and applies canonical Origin/Host checks to writes. It rejects unknown fields, invalid IDs/dates/numbers, unsupported operations/media types, invalid UTF-8 and bodies above32768 bytes. Success values pass through the versioned storage codec and must match the verified owner/request plus the canonical journal snapshot. All responses are private/no-store. Other builds/previews return404. No privileged key or secret is introduced.

## Compatibility, recovery and evidence

Three additive development migrations preserve actual remote versions:20261020073838,20261020074825,20261020082932. Failed transactional syntax attempts left no schema/history receipt. The later migrations retain the successful original transaction and apply forward fixes for note normalization, typed create sentinel and strict approval type. M001 migration/evidence remain unchanged. Its generated types are archived under supabase/types; current generated types add the two public RPC signatures. The migration guard remains in place with exact filenames/checksums and archived/current type fingerprints; adversarial drift tests remain mandatory.

For application rollback, deploy the previous Worker and revoke/expire development paper grants; preserve stored records and migration history. Fix retained data with reviewed forward migrations, never reset the database. The disposable fixture cleanup is separately guarded by exact IDs, metadata/email and dependency checks and must not be used as a real-user deletion workflow. Production retention/deletion/legal-hold policy remains pending. Notes and owner/audit metadata are private user data; secrets and broker records are absent.

Acceptance before release:48 real rollback-only database assertions;62 local API/codec/schema-contract assertions;83 real local HTTP assertions including simultaneous writers and direct RPC bypass attempts; six post-process-restart assertions; existing Auth/profile52-assertion regression. The full CI suite, preview gates, main deployment and deployed HTTP suite must also pass. Reports distinguish saved evidence from live tests; CI does not contact Supabase using privileged credentials.

The security advisor's schema findings are resolved. Auth leaked-password protection is disabled on this Free development project and requires Pro or above; record it as a production Auth requirement rather than claiming a clean Auth advisor. See [Supabase password security](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). INFO unused FK indexes are retained for referential integrity workloads; no missing-FK-index finding is accepted.
