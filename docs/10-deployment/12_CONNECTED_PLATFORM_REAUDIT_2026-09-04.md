# Connected Platform Re-Audit — 2026-09-04

## GitHub
- Canonical repository: private `Sumit413512/nivedge` on `main`.
- Deterministic CI + production runtime smoke verification passed on run #22 for commit `6948a775c4f76f2b8448850e51ca261e7fe651a4`.
- Vercel status for that source revision is `success`.
- Branch-protection read endpoint returns `403 Resource not accessible by integration`; no assumption is made about current protection state.
- Repository rulesets endpoint returns 403 with message that GitHub Pro or public visibility is required for this private repository feature.
- Repository-level governance still includes CODEOWNERS, PR checklist and Dependabot configuration in source control.

## Supabase
- Designated project: `cnpsvfpcxbrygynihlxs`.
- Public tables: 0.
- Auth users: 0.
- Storage buckets: 0.
- Storage objects: 0.
- Public functions: 0.
- Public RLS policies: 0.
- Migrations: 0.
- Edge Functions: 0.
- Development branches: 0.
- Security and performance advisor findings: 0 at last audit.
- Active modern publishable key exists; value is intentionally not recorded.
- Installed baseline extensions include platform defaults such as `pgcrypto`, `uuid-ossp`, `pg_stat_statements`, `supabase_vault` and `plpgsql`; no product-specific extension decision is inferred from this.

## Gmail
- Gmail connector is authenticated.
- User label `Nivedge` exists.
- Label currently contains 1 message / 1 thread and 0 unread messages.
- No Nivedge email has been sent, archived, deleted, forwarded or drafted by the build process.
- Transactional email provider/sender domain remains undefined.

## Vercel
- GitHub deployment status reports success.
- Production alias supplied by user: `https://nivedge.vercel.app/`.
- Direct Vercel connector access returns 403 for scope `skj1200519-gmailcoms-projects` and identifies team `team_kvt31mD1zHepHjaaB2b0uyAR`.
- Vercel states the integration must be re-authenticated to that scope or use credentials with access.
- Live browser/screenshot/console/network verification therefore remains blocked and is not claimed.

## Gate effect
Infrastructure discovery is materially complete for available authorized surfaces. Gate 0 still fails because authoritative product purpose, primary user/JTBD and related product facts are absent. No product schema, auth workflow, API or final UI should be invented to bypass that blocker.
