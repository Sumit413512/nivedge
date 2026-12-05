# DNS and Hosting Domain Plan

> Historical filename retained for documentation-matrix compatibility. Vercel is no longer the canonical deployment assumption.

Last updated: 2026-12-01

## Hosting boundary

Cloudflare Workers is the current verified NIVEDGE development/preview path.

Production hosting has not been explicitly selected or accepted. Vercel may be evaluated again later, but it is not a current dependency and must not be treated as canonical from this filename.

## Current state

- Stable Cloudflare workers.dev development route is verified through the deployment workflow.
- PR previews use immutable Cloudflare Preview URLs.
- Development/preview hosts are not production acceptance.
- Domain acquisition is not currently verified in the repository/infrastructure audit. Buying a domain is independent of production activation; DNS must remain unpointed to development/preview until production acceptance.
- `NEXT_PUBLIC_SITE_URL` must remain a validated clean origin appropriate to the selected environment.

## Future custom-domain process

For the explicitly selected production hosting target:

1. Confirm brand/domain/trademark and legal-launch readiness.
2. Inspect existing DNS before mutation.
3. Record current DNS records and rollback plan.
4. Add/verify the domain with the approved hosting provider.
5. Apply only the provider-required DNS records.
6. Verify domain ownership and TLS issuance.
7. Define canonical apex vs `www` behavior.
8. Configure production `NEXT_PUBLIC_SITE_URL`.
9. Verify HTTPS, HSTS, canonical URLs, redirect chains, private-route behavior and no preview-domain indexing.
10. Configure email DNS separately when a transactional sender/domain is selected; SPF/DKIM/DMARC must not be conflated with web-hosting DNS.

## Safety

- Lower TTL before a planned migration only when justified.
- Never delete MX/email/provider-verification records as a side effect of changing web DNS.
- Do not proxy or chain providers merely because a prior plan mentioned them.
- Do not point the production domain at a development Worker or preview deployment.
- DNS changes do not resolve production Auth/persistence, broker, market-data or legal gates.

## Production acceptance

The domain is not accepted until DNS resolves consistently, TLS is valid, canonical redirects and security headers behave correctly, the approved production deployment is verified live, SEO metadata points only to the canonical production domain, and rollback evidence exists.
