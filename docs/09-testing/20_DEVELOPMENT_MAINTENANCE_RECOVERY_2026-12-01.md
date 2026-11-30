# Development Maintenance / Recovery Write Gate — 2026-12-01

Status: source implementation and CI evidence are required before this control is considered verified on a commit.

## Purpose

NIVEDGE needs an incident/recovery control that can stop account-changing requests without taking public research and read-only surfaces offline. This is a development-foundation operational control only; it does not claim production operations acceptance.

The control is server-side and request-boundary based:

- environment key: `NIVEDGE_MAINTENANCE_MODE`;
- unset, blank or the exact value `false` keeps normal mutation handling enabled;
- any other configured value activates the write gate;
- `GET`, `HEAD` and `OPTIONS` remain readable;
- every other method fails closed at the private-route proxy boundary;
- blocked requests receive HTTP 503 with `{"error":"maintenance_mode"}`, `Retry-After: 60`, private/no-store caching and cookie variance;
- the gate executes before Supabase session refresh, development Auth checks, database RPCs and any future matched private mutation route.

## Covered private route families

The existing proxy matcher applies this control to the current private/runtime families, including:

- `/api/development/*`
- `/account/*`
- `/settings/*`
- `/broker/*`
- `/paper/*`
- `/execution/*`
- `/expert/*`
- `/admin/*`

The public homepage, Markets, Options, Research and `/healthz` are not converted into maintenance errors by this write gate.

## Fail-closed configuration rule

This flag deliberately does **not** use “only the string true means enabled” semantics. During an incident, a typo must not silently reopen mutations.

Examples:

- missing / blank / `false` → mutation handling continues normally;
- `true`, `1`, `on`, `tru` or any other non-empty value → unsafe methods are blocked.

Operators should use only `false` or `true`; the broader fail-closed parser is defensive.

## Executable evidence

`npm run test:maintenance-write-gate` verifies:

- safe-method classification;
- unsafe-method fail-closed behavior;
- typo/non-standard configured values still block writes;
- the proxy invokes the maintenance gate before Auth/Supabase handling;
- the 503 response contract and private/no-store headers remain present;
- current private-route matcher coverage remains attached to the central gate.

After `npm run build`, `npm run smoke:maintenance` starts the built Next.js application with maintenance enabled and verifies:

- `/healthz` remains 200 and minimal;
- the public homepage remains 200;
- a safe GET to the disabled development Paper API continues to its normal 404 runtime boundary;
- POST to development Paper and profile endpoints is intercepted with 503 `maintenance_mode` before their Auth/database route logic;
- maintenance responses include `Retry-After: 60`, private/no-store caching, cookie variance and nosniff.

CI runs both the contract test and the production-mode maintenance smoke.

## Security and product boundaries

This control does not:

- enable production Auth or persistence;
- modify Supabase schema/data;
- activate broker transport or live execution;
- provide licensed market data;
- replace database backup/restore, deployment rollback or disaster-recovery procedures;
- resolve legal/provider/production-environment gates #6, #7, #8 or #16.

It is one fail-closed operational primitive that reduces mutation risk during recovery or maintenance while preserving read-only service availability.
