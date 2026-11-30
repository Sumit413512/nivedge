# Observability and Failure Boundaries v0.1

## Correlation
Every server request gets/propagates a safe correlation ID. High-risk broker operations additionally carry execution-intent and provider-attempt IDs. IDs are references, not credentials.

Current verified development edge behavior: the Cloudflare Worker generates a fresh UUIDv4-style `X-NIVEDGE-Correlation-ID` before maintenance, abuse-budget and OpenNext handling; any caller-supplied value using that header is overwritten; the generated ID is forwarded into the application request and returned on the final Worker response. The correlation helper does not inspect or log authorization headers, cookies or request bodies. Immutable preview and stable-development probes require a valid unique ID per tested request. This is development/preview edge evidence only, not proof of a production telemetry pipeline, alert backend or retention policy.

## Metrics domains
Web/API latency/error rate; Supabase query/auth failures; broker adapter latency/status/rate limits; evidence ingestion freshness/backlog; reconciliation unknown/mismatch count; execution outcomes; email delivery once active; compliance queue age; CI/deployment state.

## Failure isolation
### Public discovery
Can remain available if broker submission is disabled. Stale evidence must be labelled.

### Evidence ingestion
Failure pauses/marks freshness-dependent metrics rather than inventing continuity.

### Analytics/stress
Failure does not mutate raw broker evidence and does not block safe read-only account access.

### Broker authentication
Reconnect required state disables dependent actions; other brokers remain isolated.

### Live execution
If provider truth cannot be established, submission for the affected scope may be disabled while reconciliation continues. Unknown status is durable/user-visible.

### Database
Integrity/auth outage disables dependent writes. Do not bypass RLS/auth to keep product online.

## Alerts
SEV-0: authorization bypass, secret compromise, evidence tampering, suspected duplicate/wrong live orders, broad sensitive-data exposure.
SEV-1: sustained execution/reconciliation failure, auth/database outage, critical connector failure.
SEV-2: evidence import backlog, partial non-critical feature degradation.

## Logging separation
Operational logs are short-lived diagnostics. Security logs support detection/investigation. Business audit events are durable application records. Broker raw evidence is a domain dataset. Do not dump all four into one log stream.

## Sensitive-data rules
No tokens, authorization headers, passwords/OTP, raw KYC/PAN, private broker payloads or full legal documents in telemetry. Error monitoring receives sanitized metadata only.

## Health endpoints
Public `/healthz` proves minimal application liveness only. Internal/provider/database readiness should use protected monitoring checks; do not expose connector secrets/status internals publicly.

## SLOs
Numeric SLO/alert thresholds are selected at Gate 4/6 using real deployment/provider behavior; do not invent production availability promises at architecture stage.