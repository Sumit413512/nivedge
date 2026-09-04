# Nivedge Security Plan — Baseline

## Permanent controls
- No secrets/tokens/private keys committed or surfaced in client bundles.
- `NEXT_PUBLIC_*` contains browser-safe values only.
- Supabase secret/service-role credentials are server-only and used only when a justified privileged workflow exists.
- Every exposed product table gets RLS before client access.
- Authorization is object/tenant/user specific; authentication alone is not authorization.
- Server-side input validation and output minimization on sensitive APIs.
- Security-invoker views or equivalent access controls.
- No public SECURITY DEFINER functions without explicit review/revoked PUBLIC execute and internal auth checks.
- Dependency versions pinned; lockfile required before production acceptance.
- Production mutations require impact analysis, backup/rollback and verification.

## Verification gates
After every DDL change: run Supabase security/performance advisors, inspect RLS/policies, test authorized + unauthorized paths, and update migration/RTM evidence.

## Current status
Supabase has no product tables or functions; security and performance advisor findings are empty. Product threat model awaits product definition.