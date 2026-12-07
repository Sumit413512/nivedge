# Environment Strategy v0.3

Last updated: 2026-12-07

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

### Protected pre-launch custom domain / production candidate
Vercel currently hosts the acquired and verified `nivedge.net` custom domain as a **protected pre-launch surface and production-hosting candidate**. This does not constitute production acceptance.

Pre-launch Vercel controls:
- deployment protection covers all deployment targets, including custom domains;
- automatic Vercel preview deployment is disabled because Cloudflare remains the reviewed PR-preview path;
- automatic custom-domain assignment is disabled;
- repository Vercel Git deployment is fail-closed in source;
- customer Auth remains disabled until a separate approved production Supabase/Auth environment and Turnstile configuration exist.

### Production
Production is **not yet accepted**. Vercel is the current hosting candidate, but production still requires explicit hosting acceptance, designated production Supabase/Auth/persistence, approved broker/API applications, licensed market-data rights, production email/observability choices, secret custody/recovery controls and final legal/compliance acceptance.

Production Supabase now has an explicit staged lifecycle:
1. **not_designated** — no production project ref/region exists and live Vercel customer Auth/Supabase configuration remains absent;
2. **designated_unbound** — a new, isolated NIVEDGE Production project may be recorded and validated while production Auth stays disabled and no live Vercel Supabase binding exists;
3. **accepted_bound** — only after migrations, RLS/grants, Supabase checks, backup/recovery, production Turnstile, OTP delivery, secret custody, protected-domain browser acceptance and rollback evidence are all verified may production Auth/persistence be approved and bound.

Project designation is therefore not production acceptance. It creates an isolated target for controlled verification without making customer Auth live.

Cloudflare remains verified for development/preview and is not automatically a production target.

## Data isolation

Production personal/broker/trade data must not be copied to local/preview/development for convenience. Test fixtures are synthetic or explicitly approved de-identified data.

PlaceAI and NIVEDGE are separate products and must use separate persistence environments. Supabase project ref `cnpsvfpcxbrygynihlxs` is explicitly blocked in NIVEDGE runtime configuration because the 2026-09-26 audit found PlaceAI schema/data/migrations there. NIVEDGE must fail closed rather than connect to that project.

Dedicated NIVEDGE Development `pnnnujpxugsuiqmcatcz` is the approved development project. A separate explicit production designation is still required before production Auth/persistence acceptance. The production project must be a new project ref distinct from NIVEDGE Development and every project forbidden by `config/project-isolation.json`; designation alone must not populate live Vercel Auth/Supabase variables.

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
approved source revision → all required CI/preview/integration gates → migration review/apply if needed → explicitly accepted production environment → controlled Vercel production deployment/promotion without automatic custom-domain assignment → live health/security/provider verification → responsive/accessibility checks → regression → formal production acceptance → only then narrow/remove pre-launch custom-domain protection.

A development or preview deployment must never be promoted in documentation merely by changing its label.
