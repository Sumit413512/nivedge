# Developer Setup Guide v0.1

## Prerequisites
- Git.
- Node.js 22 or compatible version satisfying `package.json` engine.
- npm using the committed lockfile.
- Access to private GitHub repository as authorized.

## Setup
```bash
git clone <authorized nivedge repository URL>
cd nivedge
npm ci --ignore-scripts
cp .env.example .env.local
npm run verify
npm run typecheck
npm run build
npm run dev
```

Do not paste production secrets into source, issues, logs or chat. Fill only environment values required for the task and environment.

## Supabase
Browser/server clients use `NEXT_PUBLIC_SUPABASE_URL` and modern `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Privileged Supabase secrets are intentionally not part of baseline config.

Executable migrations are change-controlled. SQL under `supabase/drafts/` must not be copied to `supabase/migrations/` until schema/RLS review and a migration-gate decision.

## Local verification
- `npm run verify` — foundation, secrets/product/change-control checks.
- `npm run typecheck`.
- `npm run build`.
- `npm run smoke:foundation` after a build to exercise production runtime routes/headers.

## Branch / PR discipline
Create a focused branch/PR for material work when possible. Link requirement/issue, document risk and evidence, keep secrets out, and do not merge failed CI.

## Production access
Local setup does not imply production access. Vercel/Supabase/broker/Gmail production actions use separately authorized provider access and least-privilege roles.