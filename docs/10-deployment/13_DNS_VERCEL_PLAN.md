# DNS and Hosting Domain Plan

> Historical filename retained for documentation-matrix compatibility. Current topology is governed by ADR-008.

Last updated: 2026-12-06

## Hosting boundary

Cloudflare Workers remains the verified NIVEDGE development and PR-preview path.

Vercel is now the **protected pre-launch custom-domain host and production-hosting candidate**. This is not final production acceptance.

## Current domain state

Verified on 2026-12-06:

- `nivedge.net` is externally registered and attached to the NIVEDGE Vercel project.
- `www.nivedge.net` is attached and redirects to `nivedge.net` with HTTP 308.
- Vercel reports both custom domains verified.
- The external authoritative nameservers remain `ns1.dyna-ns.net` and `ns2.dyna-ns.net`.
- Vercel observes the apex through A records and reports the configuration as non-misconfigured.
- Vercel does not own the authoritative DNS zone; unrelated DNS/email records must therefore be managed at the external DNS provider.
- Vercel deployment protection is scoped to **all** deployment targets, including custom domains.
- Vercel preview deployments are disabled at the project level while Cloudflare remains the reviewed PR-preview path.
- Automatic Vercel custom-domain assignment is disabled so a Git deployment cannot silently move the public hostname.
- Repository source disables Vercel Git deployment with both `git.deploymentEnabled: false` and the compatibility `github.enabled: false`.
- Production customer Auth remains disabled and production Auth/persistence is not accepted.
- Public indexing and custom-domain DNS/publication approval remain false in `config/publication-readiness.json`.

Domain configuration is therefore **present but protected**. It must not be described as a public production launch.

## Canonical-host decision

The intended canonical web host is:

`https://nivedge.net`

`https://www.nivedge.net` redirects permanently to the apex.

This canonical-host intent remains pre-launch until production acceptance and indexing approval.

## Controlled production process

1. Confirm final brand/legal/publication readiness.
2. Confirm GitHub main/release protection.
3. Accept Vercel as the production host and designate production Auth/persistence.
4. Verify production secret custody, backup/recovery and rollback.
5. Select the exact reviewed production source SHA.
6. Build/deploy the Vercel candidate without automatic custom-domain assignment.
7. Run production health, security, private-route, responsive/accessibility and provider acceptance against the candidate.
8. Explicitly promote/assign the tested deployment to `nivedge.net`.
9. Verify apex and `www` redirect, TLS, HSTS, headers and canonical behavior while access protection is still enabled.
10. Verify robots/sitemap/canonical metadata and all legal/publication gates.
11. Only after formal production acceptance, narrow/remove pre-launch Vercel access protection and approve public indexing.
12. Record rollback target and tested rollback procedure.

## DNS safety

- Do not migrate authoritative nameservers merely to simplify web hosting.
- Never delete or overwrite MX, SPF, DKIM, DMARC or provider-verification records as a side effect of web-hosting work.
- Inspect external authoritative DNS before any future mutation.
- Lower TTL only for a planned migration where it materially improves rollback.
- Keep email-sender DNS and web-hosting DNS as separately reviewed concerns.
- A custom domain pointing at a host does not resolve production Auth/persistence, broker, market-data or legal gates.

## Production acceptance

The domain is production-accepted only when the selected Vercel deployment, production Auth/persistence, DNS/TLS, canonical redirects, security headers, private routes, legal publication, provider rights, operations/rollback and indexing state all pass the production acceptance checklist.
