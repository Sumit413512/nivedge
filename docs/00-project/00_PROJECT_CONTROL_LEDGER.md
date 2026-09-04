# Nivedge Project Control Ledger

Last updated: 2026-09-04 (Asia/Kolkata)

| Field | Current state |
|---|---|
| Project | Nivedge |
| Mode | Main Build Chat |
| Current Phase | Phase 0 — Project Discovery and Existing-State Audit |
| Current Iteration | 0.6.3 — runtime foundation verification + governance hardening |
| Project Classification | EXISTING ENGINEERING FOUNDATION + GREENFIELD PRODUCT DEFINITION |
| Repository | Private `Sumit413512/nivedge`; admin/push access verified |
| Default Branch | `main` |
| Framework | Next.js 16.3.4 App Router baseline |
| Package Manager | npm with committed lockfile v3; deterministic `npm ci` verified |
| Frontend | React 19.2.8 + strict TypeScript 7.0.2 foundation |
| Backend | Next.js server boundaries + Supabase integration boundary; product services not yet defined |
| Database | Supabase project `cnpsvfpcxbrygynihlxs` assigned to Nivedge; public schema empty |
| Auth | NOT DEFINED; Supabase auth has 0 users at audit time |
| File Storage | NOT DEFINED; Supabase storage has 0 buckets/objects at audit time |
| Email | Gmail connected for human/business operations; transactional sender/provider not selected |
| Analytics | NOT DEFINED |
| Error Tracking | NOT DEFINED |
| Hosting | Vercel only |
| CDN/DNS | Vercel-native; Cloudflare explicitly excluded by later user decision |
| Production URL | `https://nivedge.vercel.app/` supplied by user |
| Vercel Deployment | GitHub Vercel status SUCCESS for latest runtime-smoke commit |
| CI / Runtime | Run #22 PASS: install, foundation, secret scan, product gate, typecheck, build, production runtime smoke |
| Live Verification | BLOCKED — Vercel connector lacks authorization to deployment team scope; no false LIVE VERIFIED claim |
| Supabase Project | ASSIGNED and ACTIVE_HEALTHY in `ap-southeast-1`, PostgreSQL 17.6 |
| Supabase Browser Config | Active modern publishable key exists; value not exposed or committed |
| Figma File | No direct Figma capability exposed; Figma-ready specification maintained in repo |
| Logo Status | NOT PROVIDED — temporary wordmark only |
| Known Critical Issues | None proven |
| Known High Issues | Authoritative product purpose/primary user/JTBD absent; blocks Gate 0 |
| Known Medium Issues | Vercel connector team-scope authorization blocks live inspection; GitHub branch-protection endpoint is not readable by the connected app |
| Open Decisions | Product definition, users, market/geography, monetization, compliance, page inventory, auth model, data model, transactional email, custom domain |
| Blocked Items | Product-specific PRD, IA, schema, RLS policies, auth flows, product UI, product APIs, production acceptance |
| Next Gate | Gate 0 — Discovery Complete |

## Binding decisions
- Vercel is the canonical hosting/deployment platform.
- Cloudflare is superseded/out of scope unless explicitly reintroduced.
- Supabase project `cnpsvfpcxbrygynihlxs` is the designated Nivedge backend project.
- GitHub `Sumit413512/nivedge` is the source-control source of truth.
- Gmail is not assumed to be a transactional-email backend.
- No product facts, claims, personas, entities, workflows, or data model may be invented to bypass Gate 0.
- No final logo work until the user supplies the official logo.

## Evidence rules
No destructive change without impact/rollback analysis. No ACCEPTED or LIVE VERIFIED state without direct evidence. Never expose secrets or environment-variable values.