# Source Foundation Security / Accessibility Audit — 2026-09-04

Scope: product-neutral Next.js foundation only. No product-specific auth/schema/UI was assessed because Gate 0 remains blocked.

## Verified repairs
- Deterministic dependency graph committed via `package-lock.json` and CI switched to `npm ci`.
- CI repository permissions restored to read-only after one-time lockfile bootstrap.
- Browser/server Supabase clients use the modern publishable-key boundary; privileged secrets are not used.
- Supabase URL and publishable-key configuration receives explicit validation before client creation.
- Modern publishable-key format is required; secret/service-role credentials cannot satisfy the browser config contract.
- Server client remains request-scoped and uses Next.js async `cookies()`.
- Cookie writes from Server Components remain guarded; session-refresh Proxy is intentionally deferred until auth requirements exist.
- Route and global error boundaries provide generic recovery without sensitive error disclosure.
- Skip-to-content navigation and consistent `main-content` targets are present.
- Public health response is limited to liveness/service identity; internal Gate 0 state is enforced by CI and not exposed.
- Unused privileged `SUPABASE_SECRET_KEY` placeholder was removed from `.env.example` under least-privilege rules.
- HSTS is present alongside nosniff/referrer/frame/permissions/cross-origin response controls.
- A production-mode runtime smoke test boots the built server and verifies the shell, minimal health contract, cache behavior and security headers.

## Deferred by product gate
Authentication providers/Proxy refresh, authorization roles/claims, database/RLS, storage, product-specific CSP, analytics/error monitoring, and product-specific accessibility/form tests.

## External blocker
Live Vercel visual/runtime verification remains blocked because the connected Vercel integration lacks authorization to the project's team scope. GitHub Vercel deployment statuses remain successful, but this is not equivalent to live acceptance.
