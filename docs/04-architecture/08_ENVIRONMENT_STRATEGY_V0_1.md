# Environment Strategy v0.3

Last updated: 2026-12-01

## Environments

### Local
Developer machine and local Next.js/runtime tooling. Use deterministic fixtures or explicitly approved NIVEDGE non-production services. Never copy production broker credentials or production customer data into local configuration for convenience.

### CI
Ephemeral GitHub Actions environment. Performs deterministic install, security/source controls, typecheck, production build, runtime/maintenance/performance regression smoke and applicable isolated Auth/product rehearsals. Ordinary CI does not require production broker credentials or licensed production market-data access.

### Preview
Cloudflare Worker Preview is the current verified PR-preview path. Preview configuration stays non-production, private routes fail closed when required dependencies are unavailable, and preview success is not production acceptance.

### Development / integration
Dedicated NIVEDGE Development is the current hosted integration environment:
- Supabase project ref: `pnnnujpxugsuiqmcatcz`
- region: `ap-south-1`
- Cloudflare stable development Worker: current verified hosted application path.

Reviewed development migrations, RLS/privilege rehearsals, Auth/paper/restricted-runtime evidence and stable-route health/privacy probes belong to this environment only. It must not be presented as production.

### Staging
A separate staging/UAT environment may be introduced when a real provider or production-like integration requires it. It must have explicit ownership, isolated secrets/data and approved provider sandbox/UAT credentials where available. Development must not be silently relabelled as staging or production.

### Production
Production is **not yet designated**. Production requires an explicitly approved hosting target, designated production Supabase/Auth/persistence environment, approved broker/API applications, licensed market-data rights, production email/observability choices, secret custody/recovery controls and final legal/compliance acceptance.

Cloudflare is verified for development/preview, but that does not automatically select or approve Cloudflare as the production environment.

## Data isolation

Production personal/broker/trade data must not be copied to local/preview/development for convenience. Test fixtures are synthetic or explicitly approved de-identified data.

PlaceAI and NIVEDGE are separate products and must use separate persistence environments. Supabase project ref `cnpsvfpcxbrygynihlxs` is explicitly blocked in NIVEDGE runtime configuration because the 2026-09-26 audit found PlaceAI schema/data/migrations there. NIVEDGE must fail closed rather than connect to that project.

Dedicated NIVEDGE Development `pnnnujpxugsuiqmcatcz` is the approved development project. A separate explicit production designation is still required before production Auth/persistence acceptance.

## Environment variables

Browser-safe `NEXT_PUBLIC_*` variables are explicitly reviewed. Server-only secrets never receive `NEXT_PUBLIC_` prefixes. Environment variable names may be documented; secret values are not committed.

`NEXT_PUBLIC_SUPABASE_URL` must be a clean HTTPS origin. Embedded credentials, service paths, query strings and fragments are rejected. Valid approved custom-domain origins remain possible.

`NEXT_PUBLIC_SITE_URL` is also a security-sensitive clean origin. HTTPS is required outside localhost/loopback development.

Operational controls such as `NIVEDGE_MAINTENANCE_MODE` and edge-abuse budgeting are server/edge configuration. The edge request budget remains explicitly inactive until its Cloudflare bindings/entitlement/thresholds/monitoring are separately approved.

## Supabase migrations

Draft SQL remains outside `supabase/migrations` until architecture/security review. Promotion creates an immutable timestamped migration, tests it in approved NIVEDGE non-production, reviews RLS/grants/functions/advisors and recovery strategy, then applies to production only after a production environment is explicitly designated and the relevant gate passes.

## Broker and market-data integrations

Each provider has an explicit capability matrix by environment: auth flow, sandbox availability, market data, order placement, webhooks/postbacks, rate limits, static-IP/algo requirements, token lifecycle and display/redistribution rights.

No environment name alone authorizes live execution or licensed market-data usage.

## Release promotion

Current development flow:
source revision → CI green → Cloudflare Preview when applicable → isolated product/Auth rehearsal when applicable → merge → Cloudflare Development build/deploy → stable health/privacy verification → evidence recorded.

Future production flow:
approved source revision → all required CI/preview/integration gates → migration review/apply if needed → explicit production deployment target → live health/security/provider verification → responsive/accessibility checks → regression → formal production acceptance.

A development or preview deployment must never be promoted in documentation merely by changing its label.
