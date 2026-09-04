# Nivedge Risk Register

| ID | Risk | Severity | Control / mitigation | State |
|---|---|---:|---|---|
| R-001 | Guessing what Nivedge does creates the wrong product | Critical | Block product-specific PRD/schema/UI until authoritative definition | OPEN |
| R-002 | Vercel protection/403 prevents required live QA | High | Resolve deployment access, then run browser/console/network/screenshot verification | OPEN |
| R-003 | Unverified Vercel↔Supabase environment linkage | High | Inspect environment names only; configure securely after product/auth plan | OPEN |
| R-004 | Accidental exposure of Supabase privileged keys | Critical | Browser uses publishable key only; secret/service-role never NEXT_PUBLIC | CONTROLLED |
| R-005 | Missing RLS after product tables are created | Critical | RLS on every exposed table; ownership/authorization-specific policies; advisors after DDL | CONTROLLED/NOT YET APPLICABLE |
| R-006 | Non-reproducible installs without lockfile | Medium | Generate and commit lockfile after verified dependency resolution | OPEN |
| R-007 | Gmail treated as transactional application infrastructure | Medium | Keep Gmail human/ops-only unless explicitly designed otherwise | CONTROLLED |
| R-008 | Cloudflare reintroduced accidentally despite later decision | Medium | ADR/ledger mark Cloudflare superseded | CONTROLLED |
| R-009 | Final branding built around an invented logo | High | Temporary wordmark only; flexible logo slot | CONTROLLED |
| R-010 | Deployment success mistaken for completion | High | Require live QA/screenshots/regression before acceptance | CONTROLLED |
| R-011 | Brand/name collision or trademark conflict | Medium | Perform dedicated brand/legal/domain research before launch | OPEN |
| R-012 | Destructive production change without rollback | High | Impact analysis + backup + rollback + verification before mutation | CONTROLLED |