# Public Header Customer Auth Network Boundary v0.1

Date: 2026-12-06
Status: reviewed Stage 14 performance boundary

## Problem

The global header is rendered on every public NIVEDGE route. Before this change, its client effect always requested `/api/account/session` after hydration unless the isolated product-rehearsal environment was active.

That request is useful only when customer Auth is enabled. On the protected pre-launch production candidate, `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`, so the endpoint can only report Auth as unavailable. Repeating that request on every public route adds avoidable network and server work without changing the visible signed-out navigation.

## Decision

The server root layout passes one non-secret boolean to the header:

`customerAuthEnabled = NIVEDGE_CUSTOMER_AUTH_ENABLED === "true"`.

The header preserves its existing **Sign in** and **Create account** links when Auth is disabled, but it does not request `/api/account/session`.

When Auth is enabled, the existing private session-status flow remains unchanged. The endpoint still performs the authoritative server-side Auth configuration and user verification; the boolean is a performance gate, not an authorization decision.

No `NEXT_PUBLIC_*` Auth-enable variable is introduced.

## Acceptance

The production-browser performance smoke explicitly starts with customer Auth disabled and observes browser requests on every measured public route. Any request to `/api/account/session` fails the smoke.

A separate source regression verifies:
- root layout owns the server-side enablement boolean;
- SiteHeader skips its session effect when disabled;
- the isolated product rehearsal remains session-probe-free;
- no browser-visible Auth-enable environment alias is introduced.

## Security boundary

This optimization cannot enable Auth, grant access, change authorization or create a session.

Production customer Auth remains independently fail-closed under issue #16 and the production Auth readiness gate. Enabling customer Auth still requires the accepted production environment and a reviewed deployment.
