# Security architecture checkpoint — 25 November 2026

Reference benchmark: Qelly Intelligence public interface (https://qelly-intelligence.pages.dev/#/market) exposes a read-only/safe-degraded mode, source context and data freshness/confidence concepts. Public UI does not establish its server authorization, deployment topology, cryptography or penetration-test results. NIVEDGE does not copy its product, assets, layout or code.

## NIVEDGE architecture and enforceable boundaries

| Boundary | Control and evidence | Remaining acceptance |
|---|---|---|
| Edge | TLS/HSTS, frame denial, nosniff, private no-store, route probes; #237 adds baseline containment CSP | Verify combined stable build; strict nonce-based script CSP and security browser rehearsal |
| Identity | Verified Supabase Auth getUser, approved development app_metadata, signed recent TOTP, live session checks | Hosted normal customer enrollment and reviewer lifecycle |
| API | Exact method, origin/host gate on private mutations, owner-scoped RLS, strict command schemas; #238 bounded JSON read deadline | Combined authenticated denial tests, abuse/rate limits |
| Database | Dedicated project, 25 RLS-enabled product tables, private broker tables, seven scoped runtime operations, NOLOGIN role, no direct client grants | Trusted hosted least-privilege connection, narrow function ownership review |
| Secrets | Nonextractable AES-GCM versioned envelope and key rotation fixtures, no credentials stored | Hosted secret provisioning, real key custody/revocation and rotation rehearsal |
| Evidence | Reviewed immutable snapshot, deterministic input hash, private export; no claim of verified broker returns | Actual rights, source coverage and independently verified performance where applicable |
| Execution | One-time confirmation and atomic fixture CAS; unknown outcome requires reconciliation, no automatic order retry | Approved provider transport, real execution rights, hosted durable runtime |
| Recovery | Actual disposable PostgreSQL backup/restore and SQLite crash recovery; #235 bounded expiry maintenance | Hosted backup restoration, recovery objectives, maintenance schedule |
| UI | Explicit unavailable sources, paper vs real distinctions, no invented data | End-to-end supported-device and accessibility acceptance |

## Failure behavior

1. Missing rights, source evidence, current identity, valid credential or fresh MFA: deny sensitive operation.
2. Stale or absent data: mark unavailable rather than infer prices or performance.
3. Lost write response: exact scoped read-only receipt recovery, no automatic mutation retry.
4. Unknown order state: reconcile the existing intent; no repeat reservation.
5. Private responses: no shared cache; security controls are independently verified on actual development routes.
6. External provider permissions and production launch remain disabled.

Do not treat a successful build, public UI inspection, or zero advisor warnings as a security certification. Keep hosted secrets out of source and chat; do not borrow PlaceAI resources. Update acceptance evidence using exact verified commits.
