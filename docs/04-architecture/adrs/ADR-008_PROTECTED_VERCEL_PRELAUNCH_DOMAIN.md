# ADR-008 — Protected Vercel Pre-Launch Domain; Production Acceptance Pending

Date: 2026-12-06
Status: ACCEPTED

## Context

NIVEDGE's infrastructure changed after ADR-007.

The externally registered custom domain `nivedge.net` is now verified on the existing Vercel project `nivedge`. The apex resolves to Vercel and `www.nivedge.net` redirects to the apex with HTTP 308. Vercel's Git integration had also continued creating preview and production deployments even though repository source already contained `git.deploymentEnabled: false`.

At the same time, NIVEDGE still has unresolved release gates: production Auth/persistence, legal/compliance operating-model approval, broker/data rights, enforceable GitHub main protection and final production operational acceptance.

Cloudflare Workers remains the verified development and pull-request preview path.

## Decision

1. **Cloudflare remains the canonical development and PR-preview hosting path.**
2. **Vercel is selected as the protected pre-launch custom-domain host and current production-hosting candidate, not as production-accepted infrastructure.**
3. The acquired domain is `nivedge.net`; `www.nivedge.net` redirects to the apex.
4. Until publication readiness is fully approved, the Vercel project must keep deployment protection covering **all** deployment targets, including custom domains.
5. Vercel automatic preview deployment is disabled at the project level while Cloudflare owns reviewed PR previews.
6. Automatic custom-domain assignment is disabled at the Vercel project level so a Git deployment cannot silently move `nivedge.net` to a new revision.
7. Repository source keeps `git.deploymentEnabled: false` and additionally uses legacy `github.enabled: false` as a defense-in-depth compatibility guard because observed Vercel Git deployments continued despite the modern flag.
8. Production release to the custom domain must be an explicit promotion/assignment of a reviewed revision after the production acceptance gates pass. Git push alone is not release authorization.
9. Before any protected pre-launch promotion, run the repository promotion preflight against the Vercel deployment Git SHA and current `main`. The candidate must be READY, protection must still cover all targets, automatic custom-domain assignment must remain disabled, and the candidate SHA must either equal current `main` or be its ancestor with only `docs/**` / `PROJECT_STATUS.md` changes in between. Any runtime/config/workflow drift blocks promotion.
10. Public indexing, publisher activation and customer Auth remain fail-closed until their independent readiness gates pass.
11. Production Supabase/Auth/persistence remains separately undesignated and must not reuse NIVEDGE Development or PlaceAI.
12. Vercel being the current production candidate does not activate broker execution, market-data redistribution rights or legal/regulatory permissions.

## Observed pre-launch controls

As of this decision:
- Vercel SSO/deployment protection is scoped to `all`;
- project preview deployments were disabled;
- automatic custom-domain assignment was disabled;
- `nivedge.net` and `www.nivedge.net` remain attached and verified;
- customer Auth remains production-disabled;
- repository publication readiness keeps public indexing, production hosting approval, legal publication approval, production Auth/persistence approval and custom-domain DNS approval false.

These observations are pre-launch controls, not production acceptance evidence.

## Production promotion rule

A future production release requires all of the following before the custom domain is made publicly accessible:

1. exact reviewed source SHA;
2. required CI/browser/integration gates green;
3. explicit production hosting acceptance;
4. production Auth/persistence environment accepted;
5. secret custody and rollback evidence;
6. legal/publication approval;
7. provider/data-right gates for the enabled product scope;
8. GitHub release protection accepted;
9. production health/security/browser verification;
10. explicit removal/narrowing of pre-launch Vercel protection only after acceptance.

## Consequences

- ADR-006 remains historical and superseded.
- ADR-007 remains valid for the Cloudflare development boundary, but its statement that Vercel is merely historical/optional is superseded by this ADR.
- The custom domain may remain configured during pre-launch because access is protected; configuration does not equal public launch approval.
- Cloudflare Development success and Vercel build success remain separate evidence and neither alone establishes production readiness.
- Future documentation must distinguish **domain acquired/configured**, **domain access protected**, **production hosting candidate**, and **production accepted**.

## Revisit conditions

Create a new ADR when Vercel receives final production acceptance, when another production host replaces it, or when the domain/protection/promotion model materially changes.
