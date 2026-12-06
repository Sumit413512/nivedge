# Nivedge Risk Register

Last updated: 2026-12-06

| ID | Risk | Severity | Control / mitigation | State |
|---|---|---:|---|---|
| R-001 | Product purpose/JTBD is implemented inconsistently | Critical | Canonical product-definition gate + CI check | CONTROLLED / GATE RESOLVED |
| R-002 | Development hosting is mistaken for production acceptance | High | Cloudflare Preview/Development remain explicitly non-production; require separate production ADR and acceptance | CONTROLLED |
| R-003 | Vercel candidate hosting and production Auth/persistence could be bound to different or unapproved environments | Critical | Vercel is only the protected hosting candidate; require exact production Supabase/Auth linkage + isolation/secret/rollback acceptance before public promotion | OPEN |
| R-004 | Supabase privileged keys reach browser/source/logs | Critical | Browser uses publishable key only; privileged credentials remain server-side and are covered by secret scanning/review | CONTROLLED |
| R-005 | Production schema/RLS is incomplete or cross-user data isolation fails | Critical | Migration-backed schema; RLS on exposed tables; unauthorized/authorized tests; advisors after DDL | OPEN FOR PRODUCTION |
| R-006 | Non-reproducible dependency installs | Medium | Committed package-lock + deterministic npm ci + dependency/tooling audits | CONTROLLED |
| R-007 | Gmail is treated as transactional application infrastructure without an approved design | Medium | Keep Gmail human/ops-only unless a transactional sender architecture is explicitly approved | CONTROLLED |
| R-008 | Vercel/Cloudflare roles drift or duplicate one another | High | ADR-008 fixes Cloudflare as development/PR-preview and Vercel as protected pre-launch domain host/production candidate; promotion remains explicit | CONTROLLED / MONITOR |
| R-009 | Branding/domain is launched without brand/trademark/domain review | High | Dedicated brand/domain/legal review before public launch | OPEN |
| R-010 | Deployment/build success is mistaken for product completion | High | Require environment-specific browser/security/runtime/rollback acceptance | CONTROLLED |
| R-011 | Configured custom domain becomes anonymously public or indexed before production/legal acceptance | Critical | `nivedge.net` remains Vercel-protected; noindex/robots fail-closed; public access/indexing only after acceptance | CONTROLLED PRE-LAUNCH / RELEASE GATE OPEN |
| R-012 | Destructive production change occurs without rollback | High | Impact analysis + backup/restore/rollback evidence before production mutation | CONTROLLED / PRODUCTION EVIDENCE PENDING |
| R-013 | Required Terms/Privacy/Risk/Grievance disclosures are absent or unapproved at public launch | Critical | Legal-page requirements document + qualified legal/compliance signoff; do not fabricate final copy | OPEN — ISSUE #6 |
| R-014 | Hosted Supabase broker Edge Function differs from reviewed repository source | High | Restore DB inspection, verify schema/runtime prerequisites, then controlled source-parity promotion and post-deploy checks | OPEN — ISSUE #16 |
| R-015 | GitHub main can be changed without enforceable repository rules | High | Configure main ruleset/branch protection with required checks; source policy files are not sufficient | OPEN — ISSUE #8 |
| R-016 | NIVEDGE Development database cannot be independently inspected through current connector path | Critical | Resolve PostgreSQL 28P01/connector access; then verify migrations, grants, RLS, advisors and hosted runtime prerequisites | OPEN — ISSUE #16 |
| R-017 | Public Indian market data is activated without redistribution/display rights | Critical | Fail-closed provider registry + production launch-readiness gate + written provider/compliance evidence | OPEN — ISSUE #7 |
| R-018 | Broker/private account data is reused as a public platform-wide market feed | Critical | Separate account-private and platform-redistribution trust lanes; no fallback from public feed to private broker data | CONTROLLED |
| R-019 | Automatic Vercel Git deployment silently moves the custom domain to an unreviewed revision | Critical | Disable Vercel PR previews + automatic custom-domain assignment at project level; deployment protection `all`; source `git.deploymentEnabled=false` + compatibility `github.enabled=false`; explicit promotion only | CONTROLLED PRE-LAUNCH / VERIFY AT RELEASE |
