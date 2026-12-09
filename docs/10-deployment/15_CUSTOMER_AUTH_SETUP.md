# Customer registration and sign-in

Register creates an account through an email code. Sign in sends a code to an existing account. These actions use Supabase passwordless Auth, with no NIVEDGE password or browser-persisted Auth token. A confirmed email opens the account page. Access to paper data, development tools, expert review and broker actions continues to require the applicable product permissions.

## Activation

Before enabling public registration, configure a dedicated production Supabase project with email confirmation, six-digit OTPs, rate limits and custom SMTP. Set the **Confirm signup** and **Magic link** templates to send `{{ .Token }}` instead of an authentication link. Configure the canonical website origin in Supabase and avoid wildcard redirect URLs.

Plan two distinct Managed Turnstile widgets for the canonical host. The app widget uses `NIVEDGE_TURNSTILE_SITE_KEY` and the server-only `NIVEDGE_TURNSTILE_SECRET_KEY`: NIVEDGE validates this proof directly with Cloudflare Siteverify, requiring the exact hostname and `customer_auth` action. The independent provider widget uses `NIVEDGE_OTP_PROVIDER_TURNSTILE_SITE_KEY`; its secret is configured **only** in Supabase native Auth CAPTCHA. The app forwards the provider proof only after its own check passes. The app refuses production configuration if the provider key is missing, a dummy key or the same as the app key. No Turnstile secret may enter browser bundles or source control. Configure the production website with its canonical origin, dedicated production Supabase URL and publishable key, and `NEXT_PUBLIC_APP_ENV=nivedge-production`. Enable `NIVEDGE_CUSTOMER_AUTH_ENABLED=true` only after the dedicated production Supabase project, sender, account privacy terms and abuse controls are verified. Keep the flag off on previews. The development Supabase project and the blocked shared/PlaceAI project are excluded.

The production runtime accepts only the exact HTTPS Supabase project in the reviewed `accepted_bound` record and also requires `provider_otp_captcha_verified=true`. Designation without acceptance, missing provider evidence, a mismatched project URL, and either forbidden project stay disabled even if the Auth flag is set. The disposable loopback rehearsal remains separate.

### Protected acceptance before public Auth

Final production approval requires real provider/email/session evidence, so NIVEDGE has a separate fail-closed **protected acceptance** lane to avoid circular approval logic. It is not public Auth and it must never be treated as launch approval.

Protected acceptance requires all of the following at once:
- `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- `NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED=true`;
- the exact NIVEDGE Production Supabase project recorded in readiness state `acceptance_bound`;
- exact canonical host `nivedge.net`;
- `NEXT_PUBLIC_APP_ENV=nivedge-production`;
- valid Production Supabase URL + publishable key;
- two distinct non-test Turnstile site keys plus the server-only app Turnstile secret;
- a nonempty server-only `NIVEDGE_AUTH_ACCEPTANCE_EMAILS` allowlist.

This lane is **sign-in only**. The application refuses registration and sends no OTP for an email outside the acceptance allowlist. Test identities must therefore be created through an approved provider-side administrative path before the browser acceptance run. The lane never changes `production_auth_approved`, `provider_otp_captcha_verified`, email-delivery evidence or any other readiness field automatically. After real evidence is captured, disable the acceptance flag before considering final public Auth activation.

The runtime transition is machine-enforced:
1. `designated_unbound`: no Production Supabase runtime binding; both Auth modes off.
2. `acceptance_bound`: normal customer Auth stays off; protected acceptance is on; Production URL + publishable key are bound; privileged key remains forbidden.
3. `accepted_bound`: only after all provider/email/browser/ordinary-vs-owner/recovery evidence is accepted; protected acceptance is disabled again before normal customer Auth is enabled.

Do not jump directly from `designated_unbound` to public customer Auth.


The application-side Cloudflare check does **not** prove that Supabase Auth itself requires a challenge before sending OTPs. Until a reviewed provider-level design has been verified on the exact designated project, keep `provider_otp_captcha_verified=false` and production customer Auth disabled. The code keeps the exact hostname/action check at the app boundary and submits a different fresh proof for the native provider to validate. A widget hostname allowlist alone does not prove exact hostname/action enforcement, and the same token is never submitted to both verifiers. This source change does not configure the provider, bind production, or set the acceptance field.

A free pilot still needs its own project slot, a recoverable encrypted export, production-safe OTP delivery, and a real Turnstile widget. Do not pause the hosted development project until its dependencies and recovery point are verified and the owner approves the interruption. Keep development running locally or in the existing synthetic CI rehearsal while a hosted dev slot is unavailable; never point development at production.

## Entry and recovery behavior

Authentication entry points may carry a local `next` destination so a customer can return to the NIVEDGE surface they were using. The destination is normalized server-side and must remain a same-site relative path; external URLs, protocol-relative URLs, API/development routes and authentication-loop destinations fail closed to `/account`.

The email-code step supports an in-place resend. Every resend requires a fresh pair of production Turnstile proofs and remains subject to Supabase email rate limits. Choosing **Use another email** resets the entry flow without persisting the previous address in browser storage.

The public header reads only a boolean session state from `/api/account/session`. That response is `private, no-store`, varies by cookie and never returns the customer email or Auth tokens. Final public Auth may show Sign in / Create account; protected acceptance shows Sign in only; signed-in visitors see Account.

## Protected acceptance evidence endpoint

During protected acceptance only, `/api/account/acceptance-state` provides a deliberately minimal server-derived state for evidence collection. It is private/no-store, varies by Cookie, is noindex/nofollow and returns only:
- acceptance-mode availability;
- authenticated boolean;
- admin boolean;
- registration-enabled boolean;
- public-Auth-enabled boolean.

The endpoint returns 404 outside protected acceptance and never returns the account email, Supabase user ID, access token, refresh token, session cookie or CAPTCHA proof.

Protected acceptance also enforces the server-side acceptance cohort on existing sessions, not only on OTP requests. A pre-existing valid Supabase cookie for a non-cohort identity is therefore insufficient for Account or Admin authorization.

Extended account functionality is deliberately closed in this mode. Preferences, MFA-management and account-backed Watchlist writes are not part of Auth acceptance and must remain unavailable until final production Auth/persistence acceptance.

## Protected acceptance evidence provenance

Real protected-host acceptance is recorded in `config/protected-auth-acceptance-evidence.json`, not inferred from a green source rehearsal. The record remains `not_collected` until the exact protected deployment is actually tested.

A collected run is valid only when the runtime was in readiness state `acceptance_bound`: normal customer Auth off, public registration closed, protected acceptance on, browser-safe Production Supabase URL/publishable key bound, and no privileged Supabase key. Record the exact Git SHA, protected Vercel deployment ID and UTC run window. Public evidence references must be sanitized and must not contain account emails, OTPs, session/token material or privileged credentials.

Readiness-v3 ordinary/owner authorization booleans require matching passing evidence with status `reviewed`; a config-only boolean edit cannot promote production Auth.

## Acceptance

The **Customer Auth Rehearsal** GitHub workflow starts a disposable Supabase stack and Mailpit on the runner. It uses Cloudflare's official test credentials in the fixed loopback-only rehearsal path and captures synthetic email in the local mailbox. The candidate production flow uses direct Cloudflare Siteverify for the app proof and native Supabase CAPTCHA for the separate provider proof. The existing loopback browser run does not exercise both real widgets. The workflow covers first-time registration, existing-account sign-in, incorrect and expired codes, replay protection, resend, session cookies and sign-out.

The rehearsal also opens the actual app in desktop and mobile-sized Chromium. The app allows the rehearsal only in Next.js development mode on the fixed loopback addresses in the workflow. The production configuration rejects Turnstile test keys.

Run registration with a new test address, existing-account sign-in, code resend, invalid and expired code checks, and protection against reuse. Confirm that the sign-in form cannot create a user, verification precedes account access, cookies are Secure and HttpOnly, and signing out removes access on that device. Verify that a newly registered user has no expert, broker, or development permissions. Separately verify that the exact Supabase project rejects unchallenged, invalid, expired and replayed OTP challenges without delivering a code, while valid registration, sign-in and resend still work. Record only sanitized outcomes; never include challenge tokens or OTPs. Check the form on mobile and with keyboard navigation before opening it to the public.

For rollback, disable both `NIVEDGE_CUSTOMER_AUTH_ENABLED` and `NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED`. If suspending registration itself, disable new signups in the Production Supabase Auth settings as well. A protected-acceptance runtime must not be converted to public Auth by a flag-only shortcut; final readiness must first satisfy `accepted_bound`.

[Supabase email codes](https://supabase.com/docs/reference/javascript/auth-signinwithotp) · [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Supabase CAPTCHA protection](https://supabase.com/docs/guides/auth/auth-captcha)
