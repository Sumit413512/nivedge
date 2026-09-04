# Deployment Plan Baseline

Canonical platform: Vercel.

Path: local → development → Vercel preview → staging/custom environment if justified → Vercel production.

Pre-deploy gate: understood diff, deterministic dependency install, typecheck, tests, production build, migration review, environment verification, secret review, backup/rollback plan, release notes.

Post-deploy gate: inspect build/runtime logs, open real deployment URL, verify HTTPS/assets/navigation/deep links/auth/data/error boundaries/404/metadata, check console and failed network requests, capture representative live screenshots, then run responsive/accessibility/UI audit.

Current blocker: Vercel connector returns zero teams, so no deployment is executed or claimed.

Cloudflare is explicitly out of scope for deployment.
