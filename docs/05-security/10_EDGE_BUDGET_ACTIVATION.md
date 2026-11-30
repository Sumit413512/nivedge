# Edge request budget — inactive-by-default activation gate

Date: 2026-11-30

NIVEDGE includes a coarse Cloudflare edge abuse-budget hook for selected private development APIs and mutation surfaces. It is a defense-in-depth control only. It is **not** authentication, authorization, tenant isolation, an account quota, a provider rate limit, an execution safety rule, idempotency, or a financial risk control.

## Current deployment state

- `NIVEDGE_EDGE_ABUSE_ENABLED` is explicitly `false` for the stable development Worker and PR previews.
- No Cloudflare rate-limit namespace/binding is provisioned by tracked configuration.
- No paid plan, account entitlement, production credential, production host or provider permission is activated by this change.
- When disabled, the hook is inert and existing application Auth/origin/RLS behavior remains authoritative.
- Preview verification checks that private routes still reach their existing disabled/not-found boundary rather than being blocked by an unprovisioned budget.

## Enforceable source behavior when explicitly activated

- Only Cloudflare's managed `CF-Connecting-IP` value is used for the coarse edge key; caller-controlled forwarding headers are ignored.
- Private development API reads and selected mutation roots use separate read/write bindings.
- Keys are additionally scoped by Worker hostname, separating stable and preview hosts.
- Exhausted budgets return `429 rate_limited` with private/no-store caching.
- Missing/malformed activation, missing identity evidence, absent/malformed bindings, binding exceptions and bounded lookup timeout fail closed with `503 service_unavailable`.
- Public health and ordinary read-only page navigation are outside this control.

## Activation requirements

Do not change the flag to `true` until all of the following are reviewed and evidenced:

1. Cloudflare account/plan entitlement for the chosen rate-limit binding is confirmed without creating an unapproved paid commitment.
2. Distinct development/preview/production binding inventory and ownership are documented.
3. The deployed Worker receives trusted Cloudflare client-IP provenance on every protected route.
4. Shared-IP/NAT impact, accessibility and denial-of-service tradeoffs are reviewed; coarse IP limits must not be presented as user quotas.
5. Application-level identity/tenant quotas are designed separately where required.
6. Read/write thresholds, window, monitoring and rollback are explicitly approved.
7. Active hosted verification is performed with non-mutating fixtures and without exhausting real customer/shared-IP quota.
8. Existing authorization, RLS, TOTP/step-up, confirmation, idempotency and reconciliation controls remain mandatory.

A green disabled-preview probe proves only that the inactive control does not break existing private-route boundaries. It does **not** prove active rate limiting, production readiness or security certification.
