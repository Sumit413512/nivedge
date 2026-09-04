# Production Runtime Smoke Baseline

Status: implemented in CI; evidence is valid only after the corresponding workflow run passes.

## Purpose
The normal build step proves compilation, not runtime behavior. This smoke test boots the built Next.js application in production mode and verifies a minimal product-neutral serving contract before deployment.

## Checks
- Production server becomes ready within 30 seconds.
- `/` returns HTTP 200 and contains the Nivedge controlled-foundation shell.
- `/healthz` returns HTTP 200 with only `status=ok` and `service=nivedge-web`.
- `/healthz` sends a no-store cache policy.
- Core response security headers match the configured baseline: nosniff, frame deny, strict referrer policy, COOP, CORP and HSTS.
- Gate 0 remains enforced separately by `npm run check:product-gate`; internal gate state is not exposed by the public liveness endpoint.

## Boundary
This is local production-runtime verification inside CI. It is not a substitute for Vercel live browser verification, network/console inspection, screenshot audit, or production acceptance.
