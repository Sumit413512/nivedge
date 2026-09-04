# Dependency Inventory v0.1

Source of truth for exact transitive dependency graph: `package-lock.json`.

## Runtime
- Next.js `16.3.4` — App Router/web runtime.
- React `19.2.8`.
- React DOM `19.2.8`.
- `@supabase/ssr` `0.12.5` — SSR client/cookie integration boundary.
- `@supabase/supabase-js` `2.112.4` — Supabase JS client.

## Development
- TypeScript `7.0.2`.
- `@types/node` `26.4.1`.
- `@types/react` `19.2.18`.
- `@types/react-dom` `19.2.7`.

## Runtime platform
- Node.js engine `>=22.0.0`.
- npm lockfileVersion 3; CI installs with `npm ci --ignore-scripts`.

## Supply-chain controls
- Versions are pinned in `package.json` at baseline.
- Lockfile committed.
- Dependabot checks npm and GitHub Actions weekly.
- Dependency updates require CI/build/runtime smoke and review for security/runtime changes.
- Avoid adding UI/analytics/chart packages unless they provide product value that outweighs bundle/security/maintenance cost.

This inventory must be updated whenever direct dependencies change.