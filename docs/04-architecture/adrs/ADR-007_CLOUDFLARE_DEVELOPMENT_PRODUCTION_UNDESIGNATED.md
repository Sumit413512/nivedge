# ADR-007 — Cloudflare Development Path; Production Hosting Undesignated

Date: 2026-12-06
Status: ACCEPTED FOR DEVELOPMENT BOUNDARY; PRODUCTION-HOSTING PORTION SUPERSEDED BY ADR-008

## Supersession note

ADR-008 preserves this ADR's Cloudflare development/PR-preview decision but supersedes the statement that Vercel is only historical/optional. Vercel is now the protected pre-launch custom-domain host and production-hosting candidate; production acceptance remains pending.

## Context

NIVEDGE now has a verified Cloudflare Workers development deployment and Cloudflare PR-preview path, with CI, health, privacy/security and market-stream probes. The historical Vercel project still exists but Git-triggered Vercel deployment is disabled in source and Vercel is not a current release dependency.

Development hosting success is not production acceptance. NIVEDGE still has unresolved production Auth/persistence, legal/compliance, external market-data/broker rights, operational ownership and release-governance gates.

## Decision

1. Cloudflare Workers is the canonical **development and PR-preview** hosting path.
2. No provider is designated as NIVEDGE production hosting until an explicit production decision and acceptance record exists.
3. Vercel remains historical/optional and must not be treated as a production dependency unless a later ADR explicitly reselects it.
4. A custom domain must not be pointed at the stable development Worker or a PR preview.
5. Domain purchase may occur independently, but DNS activation requires the selected production target, canonical-host policy, TLS/security verification, rollback and production environment acceptance.
6. Production Auth/persistence must be isolated from development and PlaceAI and must pass schema/RLS/backup/recovery/security acceptance.
7. Provider/broker/market-data activation remains governed by its own rights and production gates.

## Consequences

- ADR-006 is superseded.
- Current CI → Cloudflare Preview → Cloudflare Development remains unchanged.
- Production DNS, production secrets, production Auth/database and rollback are intentionally unconfigured until approved.
- Historical Vercel deployment evidence remains useful as history but does not define current architecture.
- No production claim may be made from a development workers.dev URL.

## Revisit conditions

Create a new ADR when the production hosting target is selected or when Cloudflare/Vercel/another provider becomes an approved production dependency.
