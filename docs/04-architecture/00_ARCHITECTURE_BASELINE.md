# Nivedge Architecture Baseline

Status: PROVISIONAL FOUNDATION — NOT ARCHITECTURE FREEZE

## Current platform topology
Browser → Vercel-hosted Next.js 16 App Router → server/client Supabase boundaries → assigned Supabase project.

GitHub `main` is source control and drives CI/Vercel Git integration. Gmail is connected for human/business operations. Cloudflare is excluded.

## Frontend/server principles
- React Server Components by default; client components only where interaction requires them.
- Strict TypeScript.
- Server-side authorization and validation for protected operations.
- Environment contracts separate browser-safe public config from server-only secrets.
- Security headers, health endpoint, accessibility focus/reduced-motion baseline already exist.

## Supabase principles
- Browser gets publishable key only.
- Never expose secret/service-role key.
- RLS on all exposed product tables.
- Authorization predicates must be resource-specific; `authenticated` alone is insufficient.
- UPDATE policies require SELECT + USING + WITH CHECK where applicable.
- Authorization roles belong in app metadata, not user-editable metadata.
- Views exposed to clients use security-invoker behavior where applicable.

## Not frozen until Gate 0/1
Product modules, entities, schemas, auth providers, roles, APIs, storage buckets, background jobs, analytics and transactional email.