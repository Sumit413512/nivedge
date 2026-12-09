# Production Customer Auth Readiness — v0.1

Last updated: 2026-12-09
Status: **BLOCKED / FAIL-CLOSED**
Authoritative gate: GitHub issue #16, `config/production-auth-readiness.json`, and `config/protected-auth-acceptance-evidence.json`.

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

As observed through the 2026-12-09 Auth continuation:
- designated NIVEDGE Production is `ankuegrccqbzylznemes` in `ap-south-1`, `ACTIVE_HEALTHY`, and remains `designated_unbound`;
- hosted inspection found 0 application migrations, 0 public tables and 0 Auth users;
- Supabase security/performance/health checks reported complete with no current issues;
- `NIVEDGE_CUSTOMER_AUTH_ENABLED=false` in Vercel production;
- no production `NEXT_PUBLIC_SUPABASE_URL` or publishable key is bound to the production runtime yet;
- NIVEDGE Development `pnnnujpxugsuiqmcatcz` is INACTIVE and is not used for this continuation;
- the server-side NIVEDGE admin allowlist remains configured;
- Vercel custom-domain access remains protected.

## Protected acceptance boundary

Readiness v3 uses four distinct lifecycle states:

`not_designated -> designated_unbound -> acceptance_bound -> accepted_bound`

- `designated_unbound`: the Production project is recorded but no Production Supabase URL/key is bound to the runtime; public Auth and protected acceptance are both off.
- `acceptance_bound`: public customer Auth remains off, protected acceptance is on, and only the browser-safe Production Supabase URL/publishable key may be bound for the controlled real OTP/session/admin run. A privileged Supabase key remains forbidden.
- `accepted_bound`: final approved state only after every mandatory provider, hosted role-separation, recovery and operational field is true; protected acceptance is disabled again before normal public Auth is enabled.

Merged PR #446 adds a separate sign-in-only acceptance lane so real provider/email/session evidence can be collected without setting final production Auth approval first. The lane requires public customer Auth to remain false, the exact designated Production Supabase project, the canonical `nivedge.net` host, real dual Turnstile configuration and a nonempty server-side acceptance-email allowlist.

The follow-on session boundary additionally requires an accepted session email to remain in that server-side cohort on every protected private read or mutation. In protected acceptance:
- public registration is closed;
- non-cohort sessions fail closed;
- administrator access still requires the independent NIVEDGE admin allowlist after cohort authorization;
- preferences, MFA-management and account-backed watchlist writes remain closed;
- `/api/account/acceptance-state` exposes only private/no-store authorization booleans and no email, user ID or tokens;
- no readiness field changes automatically.

See `docs/09-testing/29_PROTECTED_AUTH_ACCEPTANCE_2026-12-09.md`.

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
10. protected acceptance proves registration stayed closed (`protected_registration_closed_verified=true`);
11. a real ordinary authenticated session succeeds and the same ordinary identity is denied `/admin` (`ordinary_session_verified=true`, `ordinary_admin_denial_verified=true`);
12. a real owner authenticated session succeeds and `/admin` is granted only through the independent server-side NIVEDGE admin allowlist (`owner_session_verified=true`, `owner_admin_allowlist_verified=true`);
13. sign-out invalidates the accepted session (`signout_invalidation_verified=true`);
14. incident rollback/recovery procedure accepted;
15. publication readiness agrees that production Auth/persistence is approved;
16. production uses browser-safe Supabase URL/publishable key only; no application dependency on a Supabase secret/service-role key.

## Forbidden shortcuts

- Do not reuse NIVEDGE Development `pnnnujpxugsuiqmcatcz` as production.
- Do not use the PlaceAI-associated project `cnpsvfpcxbrygynihlxs`.
- Do not enable customer Auth first and verify RLS/recovery later.
- Do not infer provider-level CAPTCHA enforcement from the app's Siteverify check or the loopback-only rehearsal. Keep the provider acceptance field false until both the negative provider cases and legitimate journeys are verified. Do not send one single-use token to two verifiers.
- Do not introduce `SUPABASE_SECRET_KEY`, service-role or `sb_secret_` material into application source.
- Do not remove Vercel pre-launch protection merely to test Auth.
- Do not infer a clean advisor state from unavailable Supabase checks.

## Promotion rule

Changing `production_auth_approved` to true requires readiness schema `nivedge-production-auth-readiness/v3`, the distinct production project identity, every acceptance boolean to be true, and matching `reviewed` provenance in `config/protected-auth-acceptance-evidence.json`. CI rejects partial approval states and impossible authorization evidence. Protected acceptance itself is not approval: evidence is valid only for a run recorded as `acceptance_bound` with normal customer Auth off, public registration closed, protected acceptance on, browser-safe Production Supabase URL/key bound, and no privileged key. Final `accepted_bound` requires the temporary protected-acceptance flag off again.
