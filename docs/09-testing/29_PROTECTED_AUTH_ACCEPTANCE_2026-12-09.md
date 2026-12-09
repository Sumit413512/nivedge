# Protected production Auth acceptance — 2026-12-09

Status: **PREPARED IN SOURCE / REAL PROVIDER EVIDENCE STILL BLOCKED**

Scope: NIVEDGE login, registration and authorization only.

## Purpose

Final customer Auth approval requires real production evidence, but public Auth must not be enabled before that evidence exists. The protected acceptance lane is intentionally narrower than production customer Auth:

- canonical host: nivedge.net;
- exact designated NIVEDGE Production Supabase project only;
- NIVEDGE_CUSTOMER_AUTH_ENABLED=false;
- public registration closed;
- sign-in restricted to pre-created, server-allowlisted acceptance identities;
- two distinct real Turnstile proofs;
- provider proof validated by native Supabase Auth CAPTCHA;
- app proof validated by NIVEDGE with exact hostname + customer_auth action;
- only identity/session/account/admin/sign-out surfaces are accepted;
- preferences, MFA-management and account-backed watchlist mutations stay closed;
- readiness flags remain unchanged until evidence is reviewed.

This mode is evidence collection, not launch approval.

## Required identities

Exactly two controlled real identities are required for the first authorization acceptance pass:

1. **Ordinary acceptance account**
   - verified email;
   - included in NIVEDGE_AUTH_ACCEPTANCE_EMAILS;
   - not included in NIVEDGE_ADMIN_EMAILS.

2. **Owner/admin acceptance account**
   - verified email;
   - included in NIVEDGE_AUTH_ACCEPTANCE_EMAILS;
   - included in NIVEDGE_ADMIN_EMAILS.

Do not create either identity through public registration. Create them only through an approved provider-side administrative Auth path while public signup remains disabled.

## Provider prerequisites

Before any real code is requested:

- configure a dedicated Cloudflare Turnstile widget for the NIVEDGE application challenge;
- configure a second, distinct Turnstile widget for Supabase native Auth CAPTCHA;
- add only the provider widget secret to NIVEDGE Production Supabase Auth CAPTCHA;
- keep the application widget secret only in the NIVEDGE server environment;
- confirm the hosted Auth email template emits {{ .Token }} as the six-digit code;
- confirm Site URL / allowed redirects use the canonical protected NIVEDGE origin;
- confirm the production email sender path can deliver to both controlled identities;
- keep public signup disabled.

Supabase documents hosted CAPTCHA configuration under Auth -> Bot and Abuse Protection and supports Cloudflare Turnstile. Hosted email templates can use {{ .Token }} for the OTP.

References:
- https://supabase.com/docs/guides/auth/auth-captcha
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/auth-smtp

## NIVEDGE protected-acceptance runtime prerequisites

The protected host must use all of the following simultaneously:

- NEXT_PUBLIC_APP_ENV=nivedge-production;
- NEXT_PUBLIC_SITE_URL=https://nivedge.net;
- Production Supabase URL for ankuegrccqbzylznemes;
- matching Production publishable key;
- NIVEDGE_CUSTOMER_AUTH_ENABLED=false;
- NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED=true;
- NIVEDGE_AUTH_ACCEPTANCE_EMAILS=<ordinary>,<owner>;
- real NIVEDGE_TURNSTILE_SITE_KEY;
- real server-only NIVEDGE_TURNSTILE_SECRET_KEY;
- distinct real NIVEDGE_OTP_PROVIDER_TURNSTILE_SITE_KEY;
- existing server-only NIVEDGE_ADMIN_EMAILS owner allowlist.
- readiness state `acceptance_bound`.

In `acceptance_bound`, the browser-safe Production Supabase URL/publishable key may be present only because public customer Auth remains false and the separate protected-acceptance flag is true. No privileged Supabase key is allowed.

Never put CAPTCHA secrets, OTPs, session cookies or provider administrative credentials into GitHub evidence.

## Real acceptance sequence

### A. Unauthenticated boundary

Before signing in:

- /register must show registration closed;
- sign-in may be available only while the protected acceptance configuration is complete;
- /api/account/acceptance-state must be private/no-store;
- it must return acceptance mode with authenticated=false, admin=false, registrationEnabled=false, publicAuthEnabled=false;
- no account email, ID, access token or refresh token may be returned.

### B. Provider CAPTCHA negative case

On the exact NIVEDGE Production project:

- request without a valid provider CAPTCHA proof must be rejected;
- rejected request must deliver no email;
- an expired/replayed provider proof must be rejected;
- the app proof must not be reused as the provider proof.

Record only sanitized outcome, timestamp, provider project ref and HTTP/provider error class. Never record the proof token.

### C. Ordinary account

Using the ordinary acceptance email:

1. complete both real Turnstile challenges;
2. request the real email code;
3. receive the code through the production email path;
4. verify the code in the protected NIVEDGE flow;
5. confirm /account succeeds;
6. confirm /api/account/acceptance-state returns authenticated=true, admin=false, registrationEnabled=false, publicAuthEnabled=false;
7. confirm /admin fails closed;
8. confirm preferences, account-security management and account-backed write paths remain unavailable in protected acceptance;
9. sign out and confirm the acceptance state returns unauthenticated.

### D. Owner/admin account

Using the owner account:

1. complete both real Turnstile challenges;
2. request and verify the real email code;
3. confirm /account succeeds;
4. confirm /api/account/acceptance-state returns authenticated=true, admin=true, registrationEnabled=false, publicAuthEnabled=false;
5. confirm /admin succeeds;
6. verify the admin page still states that admin access does not grant broker, execution, compliance or publication capability;
7. sign out and confirm the session is no longer accepted.

## Evidence record

The canonical machine-readable record is `config/protected-auth-acceptance-evidence.json`. Its initial state is `not_collected`; source/CI rehearsal never changes it to passing evidence.


For each real run, record:

- exact Git SHA;
- exact protected deployment ID;
- canonical hostname;
- Production Supabase project ref;
- start/end UTC timestamp;
- ordinary acceptance state booleans;
- owner acceptance state booleans;
- /admin ordinary result;
- /admin owner result;
- registration-closed result;
- provider CAPTCHA negative-case result;
- real OTP delivery result;
- sign-out/session invalidation result;
- sanitized Supabase Auth log reference, if available;
- sanitized Vercel/runtime error check.

Do not record email addresses in public evidence, OTP values, Turnstile tokens, access/refresh tokens, session cookies, SMTP credentials or Supabase privileged credentials.

Once a real run is collected, the provenance record must include the exact Git SHA, exact protected Vercel deployment ID, canonical UTC start/end timestamps, `readiness_state_during_run=acceptance_bound`, `public_auth_enabled_during_run=false`, `public_registration_enabled_during_run=false`, `acceptance_mode_enabled_during_run=true`, Production Supabase URL/publishable-key binding present, and privileged-key binding absent. Passing checks require sanitized references; email addresses and common token/credential material are rejected from those references. Evidence may be `collected_unreviewed`, but readiness-v3 role-separation fields cannot move true until the evidence status is `reviewed`.

## Acceptance-to-release rule

This run alone does not set production_auth_approved=true.

Only after the real evidence is reviewed may the corresponding readiness fields be considered for change. Readiness schema v3 requires the provider/domain fields plus these explicit protected-host authorization fields:
- `protected_registration_closed_verified`;
- `ordinary_session_verified`;
- `ordinary_admin_denial_verified`;
- `owner_session_verified`;
- `owner_admin_allowlist_verified`;
- `signout_invalidation_verified`.

The readiness validator is dependency-aware: admin-denial evidence cannot be recorded before an ordinary session is verified, owner-admin evidence cannot be recorded before an owner session is verified, and protected-session evidence cannot advance before registration-closed acceptance.

The acceptance run is valid only in readiness state `acceptance_bound`. The acceptance flag must be disabled again before any public Auth activation review; final public activation requires `accepted_bound` and all existing v3 hosted role-separation fields to remain independently verified.

## Current blocker as of 2026-12-09

The repository and connected project inspection can verify the Production project and source boundaries, but the current connected Supabase tool surface does not expose hosted Auth CAPTCHA/SMTP/signup configuration or administrative user creation. No Cloudflare Turnstile management connector is available in this chat. Production currently has zero Auth users.

Therefore the next real evidence requires authenticated provider control-plane access for:
- creating/configuring the two real Turnstile widgets;
- enabling native Supabase CAPTCHA with the provider widget secret;
- reviewing email template/SMTP/signup settings;
- administratively creating the two controlled test identities.

Until that access exists, keep public Auth and public signup off and do not mark real provider/email/admin acceptance as complete.
