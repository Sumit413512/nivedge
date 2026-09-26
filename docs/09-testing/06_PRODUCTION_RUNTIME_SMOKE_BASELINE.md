# Production Runtime Smoke Baseline

Status: implemented in CI; evidence is valid only after the corresponding workflow run passes.

## Purpose
The build step proves compilation, not runtime behavior. The smoke test boots the built Next.js application in production mode and verifies a minimal serving contract before deployment.

## Checks
- Production server becomes ready within 30 seconds.
- `/` returns HTTP 200 and contains the Nivedge wordmark plus the approved “Evidence before execution” thesis.
- `/verification`, `/methodology`, `/security` and `/experts` return HTTP 200.
- `/healthz` returns HTTP 200 with only `status=ok` and `service=nivedge-web`.
- `/healthz` sends a no-store cache policy.
- Core response security headers match the configured baseline: nosniff, frame deny, strict referrer policy, COOP, CORP and HSTS.
- The resolved product definition and Gate 0/1 state remain enforced separately by `npm run check:product-gate`.

## Boundary
This is local production-runtime verification inside CI. It is not a substitute for real Vercel browser verification, console/network inspection, screenshot audit, broker-integration tests or production acceptance.

## Header assertions
The production runtime smoke verifies the deployed Next.js response keeps the approved baseline intact:
- MIME sniffing disabled;
- clickjacking header set to `DENY`;
- strict referrer policy;
- same-origin opener/resource policies;
- camera, microphone and geolocation disabled through `Permissions-Policy`;
- HSTS present with the approved one-year max age;
- `X-Powered-By` absent.

This is runtime verification against `next start`, not only a source-text check.
