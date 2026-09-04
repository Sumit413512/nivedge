# Nivedge API / Server Contract Plan — v0.1

Prefer Server Actions for tightly coupled authenticated UI mutations and Route Handlers for broker callbacks/webhooks/integration endpoints. Do not expose internal database tables as an accidental public product API.

## Auth/account
- `GET /api/me` — minimal identity/capabilities.
- high-risk actions require verified session + step-up marker.

## Broker
- `POST /api/brokers/{broker}/authorize`.
- `GET /api/brokers/{broker}/callback` or provider-required method.
- `POST /api/broker-connections/{id}/disconnect`.
- `POST /api/broker-connections/{id}/sync` — rate limited / server governed.
- `POST /api/broker-webhooks/{broker}` — signature/source verification + idempotency.

## Opportunities
- server query for discover/profile/detail according to entitlement/compliance state.
- expert create draft/version/publish/withdraw actions.

## Evidence/metrics
- `GET /api/evidence/{id}` — only safe evidence metadata, never raw restricted payload/token/account identifier.
- stress-run create/status/result interfaces.

## Paper
- start/stop paper follow.
- paper state/result query.

## Live execution
- `POST /api/execution-intents`.
- `POST /api/execution-intents/{id}/confirm` — requires recent authentication, single-use confirmation token, eligibility/freshness recheck.
- `GET /api/executions/{id}`.

## Safety characteristics
- client cannot directly select broker token/secret columns;
- request schemas validate instrument IDs/order enums/quantities;
- execution intent stores opportunity version and server-calculated canonical order draft;
- confirm endpoint revalidates, does not trust stale client ticket fields;
- ambiguous broker response enters reconciliation state instead of blind retry;
- response errors use safe codes/correlation IDs and do not expose provider secrets.
