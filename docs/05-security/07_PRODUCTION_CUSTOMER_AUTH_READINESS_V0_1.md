# Production Customer Auth Readiness — v0.1

Last updated: 2026-12-06
Status: **BLOCKED / FAIL-CLOSED**
Authoritative gate: GitHub issue #16 and `config/production-auth-readiness.json`.

## Purpose

NIVEDGE's customer Auth application boundary is implemented and browser-rehearsed, but production Auth must not be activated merely by setting environment variables. This gate requires infrastructure, database, security, recovery and real-domain acceptance to agree before production customer sessions are enabled.

## Current verified application boundary

PRs #411, #413 and #414 provide:
- passwordless Sign in/Create account UX;
- server-side Cloudflare Turnstile Siteverify with hostname/action binding and timeout;
- enumeration-resistant sign-in behavior;
- fresh challenge for resend/recovery;
- safe same-site post-Auth continuation;
- private/no-store session status;
- session-aware navigation;
- fail-safe behavior when production Supabase is absent.

This is application readiness, not production environment acceptance.

## Current production environment state

As observed on 2026-12-06 without decrypting secrets:
- `NIVEDGE_CUSTOMER_AUTH_ENABLED=false` in Vercel production;
- no production `NEXT_PUBLIC_SUPABASE_URL`;
- no production `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
- the legacy `SUPABASE_SECRET_KEY` was removed from the production target because current NIVEDGE application source does not use privileged Supabase credentials;
- NIVEDGE Development Supabase remains preview/non-production only;
- Vercel custom-domain access remains protected.

## Mandatory production acceptance

Production Auth may be approved only after all of the following are verified against one new dedicated production Supabase/Auth project:

1. production project ownership/ref/region explicitly designated;
2. reviewed migrations applied;
3. RLS + grants verified with authorized and unauthorized cases;
4. security, performance and health advisor checks available and accepted;
5. backup + restore exercised;
6. production Turnstile site/secret verified for the canonical hostname, **and independently** provider-level OTP CAPTCHA verified for the exact Supabase project (`provider_otp_captcha_verified=true`), with rejected challenges producing no email;
7. production OTP/email delivery verified;
8. secret custody, rotation and recovery documented;
9. `nivedge.net` registration/sign-in/recovery/session browser acceptance completed while the domain is still protected;
10. incident rollback/recovery procedure accepted;
11. publication readiness agrees that production Auth/persistence is approved;
12. production uses browser-safe Supabase URL/publishable key only; no application dependency on a Supabase secret/service-role key.

## Forbidden shortcuts

- Do not reuse NIVEDGE Development `pnnnujpxugsuiqmcatcz` as production.
- Do not use the PlaceAI-associated project `cnpsvfpcxbrygynihlxs`.
- Do not enable customer Auth first and verify RLS/recovery later.
- Do not infer provider-level CAPTCHA enforcement from the app's Siteverify check or the loopback-only rehearsal. Keep the provider acceptance field false until both the negative provider cases and legitimate journeys are verified. Do not send one single-use token to two verifiers.
- Do not introduce `SUPABASE_SECRET_KEY`, service-role or `sb_secret_` material into application source.
- Do not remove Vercel pre-launch protection merely to test Auth.
- Do not infer a clean advisor state from unavailable Supabase checks.

## Promotion rule

Changing `production_auth_approved` to true requires the manifest to contain the distinct production project identity and every acceptance boolean to be true. CI rejects partial approval states.
