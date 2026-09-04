# DNS and Vercel Domain Plan

## Binding architecture
Vercel is the canonical hosting/deployment platform. Cloudflare is explicitly excluded from the active architecture unless a later user decision reintroduces it.

## Current state
Production alias supplied by user: `https://nivedge.vercel.app/`. Custom production domain has not been selected/verified in the controlled build.

## Custom-domain process
1. Select/acquire the Nivedge domain only after brand/domain/trademark review.
2. Add domain to the correct Vercel Nivedge project.
3. Use Vercel-provided DNS records or Vercel DNS according to the chosen registrar model.
4. Verify domain ownership and TLS issuance.
5. Define canonical apex vs `www` redirect.
6. Configure `NEXT_PUBLIC_SITE_URL` for production.
7. Verify HTTPS, HSTS/canonical URLs, redirect chains and no preview-domain indexing.
8. Configure email DNS separately when transactional sender/domain is selected: SPF/DKIM/DMARC must not be conflated with web hosting.

## Safety
- Inspect existing DNS before mutation.
- Lower TTL before a planned migration only when justified.
- Record old/new records and rollback path.
- Do not delete MX/email verification records while changing web DNS.
- Do not proxy Vercel through Cloudflare under the current architecture.

## Production acceptance
Domain is not accepted until DNS resolves consistently, certificate is valid, canonical redirects behave correctly, Vercel deployment is verified live, and SEO metadata points only to the canonical production domain.