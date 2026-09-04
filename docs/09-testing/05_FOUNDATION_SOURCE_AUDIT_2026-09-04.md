# Foundation Source Audit — 2026-09-04

Scope: product-neutral Next.js shell only. No product feature assumptions introduced.

## Findings
1. **Medium — stale user-facing infrastructure state.** Homepage still described Supabase as unassigned and Vercel workspace access as merely pending although Supabase had been designated and Vercel's blocker had been isolated to connector team-scope authorization.
2. **Medium — public configuration validation needed hardening.** Existing runtime checks were presence-oriented; newer `main` work hardened URL/Supabase publishable configuration before this audit patch landed.
3. **Medium — root-level catastrophic render failures lacked a `global-error.tsx` boundary.** Route-level `error.tsx` now exists, but the root layout failure path remained uncovered.
4. **Low — keyboard skip navigation was previously absent.** Newer `main` work added the skip link and consistent `main-content` targets.

## Repairs applied / retained
- Preserved the newer `main` runtime hardening, skip link, route error boundary, shared Supabase public-config validation and HSTS rather than duplicating it.
- Updated the homepage infrastructure copy to current verified state without inventing product facts.
- Added a global root error boundary with generic retry behavior and no sensitive error disclosure.

## Verification required
GitHub CI must pass deterministic `npm ci`, foundation check, secret scan, product gate, TypeScript and Next.js production build. Vercel deployment status must succeed. Live rendered verification remains blocked until Vercel team-scope authorization is repaired.
