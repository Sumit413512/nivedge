# Production Customer Auth Readiness — v0.1

Last updated: 2026-12-09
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

The production Auth lifecycle is explicitly staged:

`not_designated -> designated_unbound -> acceptance_bound -> accepted_bound`

- `designated_unbound`: Production project identity is recorded, but Vercel has no Production Supabase URL/key and both public Auth and protected acceptance are off.
- `acceptance_bound`: public customer Auth remains off, protected acceptance is on, and only the browser-safe Production Supabase URL/publishable key may be bound so the controlled real OTP/session/admin acceptance run can execute.
- `accepted_bound`: allowed only after final Auth approval, every mandatory evidence field is true, public customer Auth is enabled, protected acceptance is disabled again, and no privileged Supabase key is present.

Merged PR #446 adds the separate sign-in-only acceptance lane so real provider/email/session evidence can be collected without setting final production Auth approval first. The lane requires the exact Production Supabase project, canonical `nivedge.net`, real dual Turnstile configuration and a nonempty server-side acceptance-email allowlist. PR #449 extends the same cohort check across active sessions and private authorization paths.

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
9. public registration is independently proven closed during protected acceptance (`public_registration_closed_verified=true`);
10. an ordinary controlled account proves a real verified session (`ordinary_account_session_verified=true`);
11. that ordinary account is independently denied `/admin` (`ordinary_admin_denial_verified=true`);
12. the owner/admin controlled account proves a real verified session (`owner_account_session_verified=true`);
13. that owner/admin reaches `/admin` only through the independent server-side admin allowlist (`owner_admin_authorization_verified=true`);
14. sign-out/session invalidation is proven (`session_invalidation_verified=true`);
15. protected-domain browser acceptance is completed (`domain_browser_acceptance_verified=true`);
16. secret custody, rotation and recovery are documented;
17. incident rollback/recovery procedure is accepted;
18. publication readiness agrees that production Auth/persistence is approved;
19. final public activation disables `NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED`, enables normal customer Auth, and keeps only browser-safe Supabase URL/publishable key configured; no application dependency on a Supabase secret/service-role key.

## Forbidden shortcuts

- Do not reuse NIVEDGE Development `pnnnujpxugsuiqmcatcz` as production.
- Do not use the PlaceAI-associated project `cnpsvfpcxbrygynihlxs`.
- Do not enable customer Auth first and verify RLS/recovery later.
- Do not infer provider-level CAPTCHA enforcement from the app's Siteverify check or the loopback-only rehearsal. Keep the provider acceptance field false until both the negative provider cases and legitimate journeys are verified. Do not send one single-use token to two verifiers.
- Do not introduce `SUPABASE_SECRET_KEY`, service-role or `sb_secret_` material into application source.
- Do not remove Vercel pre-launch protection merely to test Auth.
- Do not infer a clean advisor state from unavailable Supabase checks.

## Promotion rule

Changing `production_auth_approved` to true requires the manifest to contain the distinct production project identity and **every** acceptance boolean to be true, including the explicit ordinary-user/admin-denial and owner-admin authorization evidence. CI rejects partial approval states.

Protected acceptance itself is not approval: while state is `acceptance_bound`, `NIVEDGE_CUSTOMER_AUTH_ENABLED` must remain false, `NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED` must be true, only browser-safe Production Supabase configuration may be bound, and publication Auth approval must remain false. Before final `accepted_bound`, the temporary protected-acceptance flag must be turned off again.
