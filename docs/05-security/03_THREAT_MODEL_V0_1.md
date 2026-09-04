# Nivedge Threat Model — v0.1

Method: asset / trust-boundary / abuse-case driven.

## Critical assets
1. broker access/refresh tokens and app credentials;
2. live order intent/confirmation state;
3. broker orders/trades/fills and account-linked execution history;
4. user identity/session/MFA state;
5. expert regulatory identity and controlled documents;
6. research opportunity versions;
7. evidence sets / metric calculation lineage;
8. compliance/audit/security records;
9. personal data and support/complaint records.

## Trust boundaries
- browser ↔ Vercel server;
- Vercel server ↔ Supabase;
- Nivedge ↔ broker authorization/API/webhook systems;
- Nivedge ↔ market-data provider;
- Nivedge ↔ email/notification provider;
- normal user ↔ expert organisation ↔ compliance/admin capability boundaries.

## Primary threats and controls
### T01 OAuth authorization-code/state theft
Controls: high-entropy single-use state, bind state to authenticated session/user/broker, short TTL, exact redirect URI, server-side code exchange, no code/token logging.

### T02 Broker-token exfiltration
Controls: server-only encrypted storage, no client serialization, strict logs, least privilege, rotation/revoke, secret scanner, restricted schema/role.

### T03 IDOR / cross-user brokerage data
Controls: RLS owner predicates, server resource ownership checks, no trust in request user_id, automated negative tests.

### T04 Duplicate live order from retry/race
Controls: immutable intent, single-use confirmation, server idempotency/correlation ID, state transition locking, no blind retry on ambiguous broker response, reconciliation first.

### T05 Client modifies confirmed order
Controls: server owns canonical order draft, confirmation bound to draft version/hash, server ignores client-supplied post-confirm fields and revalidates before submit.

### T06 Replay/fake broker webhook
Controls: provider signature/source checks where supported, event ID uniqueness, payload hash, timestamp/replay window, reconciliation against broker books.

### T07 Expert account takeover / fraudulent publication
Controls: MFA/step-up for publication/security changes, regulatory capability checks, immutable version log, unusual-event monitoring, rapid suspend workflow.

### T08 Performance/evidence tampering
Controls: raw source event retention, immutable hashes/IDs where feasible, metric input-set hashes, append/version calculations, restricted admin mutation, audit trail.

### T09 Simulation presented as live
Controls: execution mode required in domain model/schema/API/UI/export, tests preventing mode merge, visual text labels not color only.

### T10 Privilege escalation through user metadata
Controls: never use editable user metadata for authorization; use app metadata and database membership/capabilities with server control.

### T11 SQL/RLS misconfiguration
Controls: migration review, RLS before grants, explicit TO roles, owner filters, security-invoker views, advisor runs, owner/other/anon tests.

### T12 XSS/CSRF/open redirect
Controls: React escaping, no unsafe HTML without sanitization, secure cookies/current Next/Supabase SSR, origin/CSRF protections for state-changing endpoints, allowlisted post-auth redirects.

### T13 SSRF/provider URL injection
Controls: broker/market-data endpoints are fixed adapter configuration, never arbitrary user URLs, egress allowlisting where infrastructure permits.

### T14 Sensitive logs
Controls: structured allowlist logging, redaction, no raw auth headers/tokens/PAN/full account identifiers, retention/access controls.

### T15 Admin/insider abuse
Controls: separated privileged roles, reason-required high-impact actions, immutable audit records, least privilege, periodic access review, no shared admin accounts.

### T16 Supply-chain compromise
Controls: lockfile, deterministic install, Dependabot review, minimal dependencies, GitHub CI, secret scanning, no auto-merge of high-risk dependency updates.

## Live-order safety invariant
No path may reach `broker.placeOrder` unless all are true at the same server-side decision point:
- verified authenticated user;
- ownership of active broker connection;
- `order_place` capability;
- eligible opportunity/version;
- non-expired execution intent;
- exact unconsumed confirmation for current order-draft version;
- required step-up authentication state;
- pre-trade validations pass;
- idempotency/correlation state permits submission.

## Threat-model review triggers
Re-run when adding a broker, new auth method, payment flow, auto/algo execution, public API, mobile app, new admin role, new market-data source or new storage of sensitive data.
