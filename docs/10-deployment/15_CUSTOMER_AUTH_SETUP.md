# Customer registration and sign-in

Register creates an account through an email code. Sign in sends a code to an existing account. These actions use Supabase passwordless Auth, with no NIVEDGE password or browser-persisted Auth token. A confirmed email opens the account page. Access to paper data, development tools, expert review and broker actions continues to require the applicable product permissions.

## Activation

Before enabling public registration, configure a dedicated production Supabase project with email confirmation, six-digit OTPs, rate limits and custom SMTP. Set the **Confirm signup** and **Magic link** templates to send `{{ .Token }}` instead of an authentication link. Configure the canonical website origin in Supabase and avoid wildcard redirect URLs.

Create a Managed Turnstile widget for the canonical host. Store the public widget key in `NIVEDGE_TURNSTILE_SITE_KEY` and the private secret only in the server-side `NIVEDGE_TURNSTILE_SECRET_KEY` environment variable. NIVEDGE validates every production challenge directly with Cloudflare Siteverify, binding the result to the expected hostname and `customer_auth` action before Supabase is allowed to send an OTP. The Turnstile secret must never use a `NEXT_PUBLIC_` name or enter source control. Configure the production website with its canonical origin, dedicated production Supabase URL and publishable key, and `NEXT_PUBLIC_APP_ENV=nivedge-production`. Enable `NIVEDGE_CUSTOMER_AUTH_ENABLED=true` only after the dedicated production Supabase project, sender, account privacy terms and abuse controls are verified. Keep the flag off on previews. The development Supabase project and the blocked shared/PlaceAI project are excluded.

The production runtime accepts only the exact HTTPS Supabase project in the reviewed `accepted_bound` record and also requires `provider_otp_captcha_verified=true`. Designation without acceptance, missing provider evidence, a mismatched project URL, and either forbidden project stay disabled even if the Auth flag is set. The disposable loopback rehearsal remains separate.

The application-side Cloudflare check does **not** prove that Supabase Auth itself requires a challenge before sending OTPs. Until a reviewed provider-level design has been verified on the exact designated project, keep `provider_otp_captcha_verified=false` and production customer Auth disabled. A provider-native design should forward a fresh token to the provider as its sole verifier; do not redeem the same single-use token at both Siteverify and Supabase. Any change must prove equivalent exact hostname and action enforcement; a widget hostname allowlist alone is not evidence of those checks. This checkpoint does not change the current token flow or enable the provider setting.

A free pilot still needs its own project slot, a recoverable encrypted export, production-safe OTP delivery, and a real Turnstile widget. Do not pause the hosted development project until its dependencies and recovery point are verified and the owner approves the interruption. Keep development running locally or in the existing synthetic CI rehearsal while a hosted dev slot is unavailable; never point development at production.

## Entry and recovery behavior

Authentication entry points may carry a local `next` destination so a customer can return to the NIVEDGE surface they were using. The destination is normalized server-side and must remain a same-site relative path; external URLs, protocol-relative URLs, API/development routes and authentication-loop destinations fail closed to `/account`.

The email-code step supports an in-place resend. Every resend requires a fresh Turnstile challenge and remains subject to Supabase email rate limits. Choosing **Use another email** resets the entry flow without persisting the previous address in browser storage.

The public header reads only a boolean session state from `/api/account/session`. That response is `private, no-store`, varies by cookie and never returns the customer email or Auth tokens. Signed-out visitors see Sign in / Create account; signed-in visitors see Account only.

## Acceptance

The **Customer Auth Rehearsal** GitHub workflow starts a disposable Supabase stack and Mailpit on the runner. It uses Cloudflare's official test credentials in the fixed loopback-only rehearsal path and captures synthetic email in the local mailbox. The current production code uses direct Cloudflare Siteverify instead; this is app-side evidence only. The workflow covers first-time registration, existing-account sign-in, incorrect and expired codes, replay protection, resend, session cookies and sign-out.

The rehearsal also opens the actual app in desktop and mobile-sized Chromium. The app allows the rehearsal only in Next.js development mode on the fixed loopback addresses in the workflow. The production configuration rejects Turnstile test keys.

Run registration with a new test address, existing-account sign-in, code resend, invalid and expired code checks, and protection against reuse. Confirm that the sign-in form cannot create a user, verification precedes account access, cookies are Secure and HttpOnly, and signing out removes access on that device. Verify that a newly registered user has no expert, broker, or development permissions. Separately verify that the exact Supabase project rejects unchallenged, invalid, expired and replayed OTP challenges without delivering a code, while valid registration, sign-in and resend still work. Record only sanitized outcomes; never include challenge tokens or OTPs. Check the form on mobile and with keyboard navigation before opening it to the public.

Disable `NIVEDGE_CUSTOMER_AUTH_ENABLED` and redeploy to close the website entry points. If suspending registration itself, disable new signups in the production Supabase Auth settings as well.

[Supabase email codes](https://supabase.com/docs/reference/javascript/auth-signinwithotp) · [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Supabase CAPTCHA protection](https://supabase.com/docs/guides/auth/auth-captcha)
