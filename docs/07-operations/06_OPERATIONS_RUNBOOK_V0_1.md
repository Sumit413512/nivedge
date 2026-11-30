# Operations Runbook v0.1

## Routine checks
- GitHub CI status for `main` and dependency/security update queue.
- Cloudflare development/preview deployment status, health/security probes and runtime/error trends; production deployment remains separately gated.
- Supabase database/auth/storage health and advisor findings after changes.
- Broker adapter authentication/latency/rate-limit/reconciliation health once active.
- Email delivery/bounce/complaint state once transactional email is configured.
- Open reconciliation, expert/compliance and grievance queues.

## Deployment operation
Use the release checklist. Record source SHA, migrations, approved deployment target, verifier and live result. Cloudflare Workers is the current verified development/preview path; do not label development deployment evidence as production acceptance.

## Broker degradation
1. Classify read-only data vs live-order impact.
2. Disable affected live capability if authoritative order state cannot be determined safely.
3. Display provider degradation honestly.
4. Reconcile pending/unknown orders directly from broker state.
5. Re-enable only after sandbox/production probe and regression evidence.

## Evidence ingestion degradation
Do not silently show stale/incomplete metrics as current. Mark freshness/coverage and pause publication/ranking inputs that depend on missing evidence.

## Auth incident
Check Supabase/Auth provider state, session/cookie changes and deployment regressions. Avoid bypassing auth for convenience. Rotate secrets/session keys only through an incident plan because forced invalidation has user impact.

## Database incident
Freeze risky writes, identify migration/source revision, preserve logs, use backup/restore/repair plan, retest RLS and reconcile external broker events before reopening trading actions. If application writes should be frozen while read-only investigation continues, set `NIVEDGE_MAINTENANCE_MODE=true`; verify blocked writes return the stable 503 maintenance contract before relying on the containment state.

## Live execution emergency
Disable live execution globally or affected adapter/account capability. Do not auto-place compensating orders. Reconcile broker truth and communicate user-visible unknown states.

## Compliance takedown
Use capability/review action with actor/reason/timestamp. Preserve the historical opportunity/evidence/audit record; remove public availability without rewriting history.

## Status communication
Messages state affected capability, confirmed impact, workaround if safe, next evidence milestone and restoration confirmation. Never minimize trading/data uncertainty.

## Escalation
SEV-0/SEV-1 follows Incident Response Plan. Regulatory/privacy notification decisions route to approved compliance/legal owner.

## Application maintenance / recovery mode
1. Set server-only `NIVEDGE_MAINTENANCE_MODE=true` on the affected deployment environment.
2. Verify `/healthz` and public/read-only pages remain available.
3. Verify an unsafe private mutation returns HTTP 503 with `{"error":"maintenance_mode"}`, `Retry-After: 60` and private/no-store caching.
4. Preserve logs and reconcile any operation that may have been in flight before the gate was enabled.
5. Repair/recover the underlying dependency and run the relevant regression/reconciliation checks.
6. Remove the flag or set exact `false` only after restoration evidence exists.
7. Re-test the mutation path and record source/deployment SHA plus the containment/restoration evidence.

Do not use maintenance mode to mask unknown broker order state, bypass legal/provider gates, or substitute for database backup/restore and deployment rollback.
