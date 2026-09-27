# Environment Strategy v0.2

## Environments
### Local
Developer machine, local Next.js. Use mock/fixture data or an explicitly non-production Supabase environment when one exists. Never copy production broker credentials into `.env.local` casually.

### CI
Ephemeral GitHub Actions environment. Performs deterministic install, source controls, typecheck, build and runtime smoke. No production broker credentials are required for ordinary CI.

### Preview
Vercel deployment per eligible branch/PR. Uses preview-safe configuration and non-production data/integrations. Preview URLs remain non-indexable.

### Staging / integration
Required before real broker execution work. Prefer a dedicated Supabase branch/project and broker sandbox/UAT credentials when providers support them. Staging must not be a disguised path to production accounts.

### Production
Vercel production + designated production Supabase project + approved broker production applications + production email/observability providers. Secrets configured only in provider secret/environment systems.

## Data isolation
Production personal/broker/trade data must not be copied to local/preview for convenience. Test fixtures are synthetic or legally approved de-identified extracts.

PlaceAI and Nivedge are separate products and must use separate persistence environments. Supabase project ref `cnpsvfpcxbrygynihlxs` is explicitly blocked in Nivedge runtime configuration because the 2026-09-26 audit found PlaceAI schema/data/migrations there. Nivedge must fail closed rather than connect to that project. A dedicated Nivedge Supabase project must be confirmed before Auth or M001 persistence work proceeds.

## Environment variables
Browser-safe `NEXT_PUBLIC_*` variables are explicitly reviewed. Server-only secrets never receive `NEXT_PUBLIC_` prefixes. Environment variable names are documented; values are not committed.

`NEXT_PUBLIC_SUPABASE_URL` is validated centrally before browser/server/proxy Supabase clients are created. It must be a clean HTTPS origin: embedded credentials, service paths, query strings and fragments are rejected. This still permits an approved Supabase custom domain, because the application does not assume every valid project endpoint ends in `supabase.co`. CI executes project-isolation tests that require the known PlaceAI project URL and unsafe URL shapes to be rejected while allowing a distinct dedicated Supabase origin with a modern publishable key.

`NEXT_PUBLIC_SITE_URL` is also treated as a security-sensitive origin, not a free-form URL. Production/preview/staging values must be clean HTTPS origins with no embedded credentials, path, query string or fragment. Plain HTTP is accepted only for localhost/loopback development origins. This keeps future auth redirects, canonical URLs and callback construction anchored to a predictable application origin.

## Supabase migrations
Draft SQL lives outside `supabase/migrations` until architecture/security review. Promotion creates an immutable timestamped migration, tests it in non-production, runs RLS/security/performance review, records rollback/forward-fix plan, then applies production only at the appropriate gate.

## Broker integrations
Each provider has an explicit capability matrix by environment: auth flow, sandbox availability, market data, order placement, webhooks/postbacks, rate limits, static-IP/algo requirements and token lifecycle.

## Release promotion
Source revision -> CI green -> preview/integration verification -> migration review/apply if needed -> Vercel production deploy -> live smoke -> console/network/log review -> responsive screenshots -> regression -> acceptance evidence.