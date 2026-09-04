# Non-Functional Requirements v0.1

## Integrity and auditability
- Published opportunity versions are immutable; amendments create traceable successor versions.
- Broker order/fill evidence is append-oriented and reconciliation-aware.
- No UI state may convert an unknown provider response into success.
- High-risk admin decisions record actor, reason, timestamp and affected resource/version.

## Security
- Least privilege at application, Supabase grants/RLS and external-provider scopes.
- Broker credentials/tokens are server-only and never logged or exposed to browser bundles.
- Secrets never enter Git history.
- High-risk authorization is checked server-side and, where applicable, enforced again by RLS.
- Rate limiting/abuse controls are required before public transactional endpoints.

## Privacy
- Data minimization by default.
- Analytics receives no broker tokens, order payloads, PAN/KYC identifiers or unnecessary PII.
- Personal-data purpose, retention and deletion/legal-hold behavior is documented before collection.

## Availability and resilience
- Provider degradation must fail safely: browsing may degrade independently from broker execution.
- Broker submission uses idempotency/reconciliation and bounded retries.
- Critical operational workflows have rollback/recovery instructions.
- Health/readiness endpoints expose minimal non-sensitive state.

## Performance
- Public routes target good Core Web Vitals under production conditions.
- Marketplace lists use pagination/filtering; no unbounded queries.
- RLS predicate columns are indexed where justified.
- Large evidence imports are asynchronous/batched rather than blocking a web request.

## Accessibility
Target WCAG 2.2 AA for user-facing web surfaces, with keyboard-only operation, visible focus, semantic structure, text equivalents for visual analytics, reduced-motion support and accessible validation/error messaging.

## Compatibility
Support current stable evergreen browsers plus the previous two major versions where feasible; test current iOS Safari and Android Chrome on representative mobile widths.

## Observability
- Structured logs with correlation/request IDs.
- Error events include route/provider/operation classifications without credentials or sensitive payloads.
- Execution/reconciliation anomalies generate operational alerts.
- Audit logs are separate from general debug logs.

## Maintainability
- Strict TypeScript.
- Versioned domain contracts and migrations.
- Deterministic dependencies via lockfile/`npm ci`.
- CI verifies product gate, secret patterns, change-control boundaries, typecheck, production build and runtime smoke.

## Recoverability
- Database changes are migration-backed and rollback/forward-fix planned.
- Deployment rollback uses verified Vercel release history.
- Backup/restore strategy is tested before production acceptance.

## Regulatory adaptability
Regulatory labels, disclosures, expert eligibility, evidence displayability and broker capabilities must be configuration/version driven rather than hard-coded assumptions.