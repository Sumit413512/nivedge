# Environment Strategy v0.1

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

## Environment variables
Browser-safe `NEXT_PUBLIC_*` variables are explicitly reviewed. Server-only secrets never receive `NEXT_PUBLIC_` prefixes. Environment variable names are documented; values are not committed.

## Supabase migrations
Draft SQL lives outside `supabase/migrations` until architecture/security review. Promotion creates an immutable timestamped migration, tests it in non-production, runs RLS/security/performance review, records rollback/forward-fix plan, then applies production only at the appropriate gate.

## Broker integrations
Each provider has an explicit capability matrix by environment: auth flow, sandbox availability, market data, order placement, webhooks/postbacks, rate limits, static-IP/algo requirements and token lifecycle.

## Release promotion
Source revision -> CI green -> preview/integration verification -> migration review/apply if needed -> Vercel production deploy -> live smoke -> console/network/log review -> responsive screenshots -> regression -> acceptance evidence.