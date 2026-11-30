# Error and Logging Requirements v0.1

## Log classes
1. Application operational log — request/service/provider state.
2. Security log — authentication, authorization denials, suspicious activity, key security events.
3. Audit log — durable actor/action/resource/version/reason evidence for sensitive business actions.
4. Broker reconciliation log — provider request classification, acknowledgement and later reconciliation state without leaking credentials.

## Structured fields
Timestamp, environment, service, severity, event name/code, correlation/request ID, actor reference where permitted, resource type/ID, provider, operation, outcome classification, duration and safe error code.

The current Cloudflare development/preview edge establishes a server-owned correlation reference before request handling and returns it to the caller. Client-supplied values cannot select that internal identity. Correlation is deliberately metadata-only: request bodies, authorization headers, cookies and credentials are not inspected or copied into the ID.

Development browser acceptance also inspects the captured loopback Next server log after the completed product journey. The bounded smoke rejects selected fatal/unhandled runtime markers and exact exposure of the disposable rehearsal DB URL/admin key, while never printing raw log lines or secret values. This is development redaction/runtime evidence only; it is not a production telemetry, retention or alerting implementation.

## Never log
- access/refresh tokens;
- API/service-role/database secrets;
- passwords/OTP values;
- full authorization headers/cookies;
- raw KYC/PAN data;
- unnecessary complete broker order payloads;
- private keys or signing material.

## Error taxonomy
- validation/input;
- unauthenticated;
- unauthorized;
- stale state/conflict;
- provider unavailable/rate limited;
- provider rejected;
- timeout with unknown authoritative outcome;
- reconciliation mismatch;
- internal dependency/database;
- security/abuse.

## User-facing behavior
Messages explain the recovery action without exposing stack traces/internal IDs unnecessarily. Financial/execution uncertainty uses an explicit 'status unknown — reconciling' state rather than generic failure/success.

## Alerting
Critical: secret exposure, authorization bypass, suspicious privilege change, duplicate/incorrect order risk, evidence tampering, data-loss/restore failure.
High: sustained broker connector failure, reconciliation backlog, auth outage, repeated database errors.

## Retention
Retention period must follow the final regulatory/privacy operating model. Audit/security retention is defined independently from ephemeral debug logs. Production log exports must preserve access control and redaction.