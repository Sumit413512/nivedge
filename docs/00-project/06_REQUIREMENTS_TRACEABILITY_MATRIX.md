# Nivedge Requirements Traceability Matrix — Phase 0

| ID | Requirement | Source | State | Evidence / next verification |
|---|---|---|---|---|
| REQ-001 | Name is Nivedge | User/master | VERIFIED | Repo/project naming |
| REQ-002 | Official logo later; do not invent final logo | User/master | VERIFIED CONTROL | Temporary wordmark only |
| REQ-003 | Human-designed, non-generic UI | User/master | PLANNED | Design QA after product definition |
| REQ-004 | Inspect existing systems before mutation | Master | VERIFIED CONTROL | GitHub/Supabase/Vercel/Gmail audited |
| REQ-005 | Never fake platform action/verification | Master | VERIFIED CONTROL | 403 recorded as blocked, not passed |
| REQ-006 | Maintain ledger/logs/risks/decisions/RTM | Master | IN PROGRESS | `/docs/00-project` |
| REQ-007 | Vercel-only deployment | Later user decision | VERIFIED | GitHub Vercel status success |
| REQ-008 | Cloudflare excluded | Later user decision | VERIFIED | ADR/ledger |
| REQ-009 | Supabase backend project assigned | User decision | VERIFIED | Project audit |
| REQ-010 | Secure Supabase client boundaries | Master/security | BUILT baseline | `@supabase/ssr`; privileged key prohibited in browser |
| REQ-011 | RLS on every exposed product table | Supabase security | BLOCKED/NOT YET APPLICABLE | Verify after schema exists |
| REQ-012 | Product purpose must be authoritative | Master Gate 0 | BLOCKED | No source defines it |
| REQ-013 | Primary users/JTBD must be authoritative | Master Gate 0 | BLOCKED | Depends on REQ-012 |
| REQ-014 | GitHub CI must build/typecheck/check secrets | Master | VERIFIED | Latest audited CI run successful |
| REQ-015 | Production must be live-browser verified | Master | BLOCKED | Vercel fetch returns 403 |
| REQ-016 | Responsive QA mobile/tablet/desktop/wide | Master | BLOCKED | Requires accessible live product UI |
| REQ-017 | Accessibility/security/performance review | Master | PLANNED | Phase-gated checks |
| REQ-018 | Gmail/email infrastructure must be explicit | Master | PLANNED | Gmail connected; transactional architecture TBD |
| REQ-019 | PDFs derive from validated source docs | Master | PLANNED | PDF plan maintained; no cosmetic PDFs yet |
| REQ-020 | Rollback and regression evidence required | Master | PLANNED | Required at release gates |