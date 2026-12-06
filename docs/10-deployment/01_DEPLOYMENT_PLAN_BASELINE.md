# Deployment Plan Baseline

Last updated: 2026-12-01

## Current platform state

Cloudflare Workers is the verified NIVEDGE **development and PR-preview** hosting path.

Current path:
local → CI → Cloudflare Preview when applicable → stable Cloudflare Development → separately approved staging/production environment when required.

Vercel is now the protected pre-launch host for the acquired `nivedge.net` custom domain and the current production-hosting candidate. It is **not production-accepted**. A successful Cloudflare development/preview deployment or Vercel candidate deployment must not be relabelled as production acceptance.

The custom domain remains access-protected; automatic Vercel preview deployment and custom-domain assignment are disabled.

## Pre-deploy gate

Before any hosted promotion:
- understand and review the exact diff/source SHA;
- deterministic dependency install and security/dependency controls pass;
- relevant domain/product tests pass;
- strict TypeScript and production build pass;
- public build-artifact policy passes;
- migration/change-control review passes where applicable;
- environment/project isolation is verified;
- secret scope is reviewed without exposing values;
- backup/forward-fix/rollback or containment plan exists for risky changes;
- production/legal/provider gates are not silently bypassed.

## Current development deployment gate

For Cloudflare Preview/Development:
1. build the Worker from the approved source revision;
2. reject public source-map artifacts;
3. keep preview/stable routing explicit;
4. verify `/healthz`;
5. verify stable route and privacy/security boundaries;
6. run relevant preview private-route probes;
7. record exact source SHA and workflow evidence.

Cloudflare development success proves only that development deployment path.

## Future production gate

Before a first public production promotion:
1. explicitly approve Vercel as the production hosting target;
2. designate the production Auth/persistence environment;
3. verify production secret custody and recovery;
4. verify broker/API and market-data contractual rights;
5. complete legal/compliance release gates;
6. document target-specific rollback/promote behavior;
7. deploy the approved source SHA;
8. verify live routes, health/security boundaries, provider behavior, responsive/accessibility behavior and runtime observability;
9. explicitly select/promote the reviewed Vercel deployment revision;
10. verify `nivedge.net` and `www` TLS/redirect/security behavior while still protected;
11. record formal production acceptance;
12. only then narrow/remove pre-launch Vercel protection for public access.

No hosting-provider status alone constitutes product or production acceptance.
