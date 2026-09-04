# ADR-003 — Broker secrets are private server-only material

Status: ACCEPTED
Date: 2026-09-04

## Context
Broker connections may require OAuth/access/refresh tokens or broker-specific application credentials. Compromise could create account/execution risk.

## Decision
- Nivedge never asks users for broker passwords.
- Broker authorization happens on broker-owned authentication surfaces where supported.
- Authorization codes are exchanged server-side.
- Browser/client APIs receive connection IDs, capabilities and health state only; never usable broker tokens.
- Token/secret material resides in a non-client-exposed private server boundary and is encrypted at rest using an approved key-management approach.
- Raw broker callbacks/events that contain sensitive account/provider identifiers are restricted separately from user-facing normalized evidence.
- Service-role/privileged Supabase credentials never appear in browser code or `NEXT_PUBLIC_*` variables.

## Consequences
- `broker_connections` contains non-secret connection metadata.
- secret material is stored separately (`private` schema or equivalent approved vault/boundary).
- disconnect/revoke flows invalidate provider and local secrets where supported.
- logs must redact authorization codes, access/refresh tokens and sensitive broker identifiers.
