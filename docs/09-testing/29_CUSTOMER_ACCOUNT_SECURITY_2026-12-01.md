# Customer Account Security Acceptance — 2026-12-01

Status: implemented on the feature branch; acceptance requires CI plus the isolated customer-auth Chromium rehearsal on the exact commit.

## Purpose

NIVEDGE already had a reusable Supabase TOTP/session-security manager and a verified customer email-OTP account flow, but the customer `/account` page did not expose those security controls. This batch connects the existing pieces without enabling a new authentication provider or designating a production environment.

## Mounting boundary

The customer account security manager is rendered only after both conditions hold:

1. `getCustomerAuthConfig()` returns a verified customer-auth configuration for the current host/environment;
2. the server verifies the signed-in Supabase customer with `auth.getUser()` and `isVerifiedCustomer(...)`.

If customer Auth is not configured, the account route continues to fail closed. A component is not mounted merely because Supabase public environment variables exist.

The route-specific primary-method descriptor is `email_otp / Email verification code`, matching the verified customer flow. The provider-neutral global `configuredPrimaryAuthMethods` array remains intentionally empty; no OAuth/password/magic-link/phone/SAML provider is silently enabled.

## Customer controls

When the verified account route is available, the customer can:

- view the account security summary;
- enroll a TOTP authenticator;
- verify the authenticator and raise the session to AAL2;
- explicitly review and revoke other sessions;
- remove the verified authenticator only through the explicit confirmation flow;
- sign out the current customer session.

The manager retains the existing boundary that client-side MFA success is not server authorization evidence for high-risk broker/execution actions.

## Transient TOTP material

The authenticator secret is shown only as transient enrollment UI material. The implementation and rehearsal must not store it in local/session storage, log it, put it in analytics, or persist it to NIVEDGE application tables.

The Chromium rehearsal reads the transient secret only inside the disposable test process so it can compute a real RFC-style TOTP and verify the actual Supabase MFA flow. It does not print or persist that secret.

## Isolated real-auth rehearsal

The customer-auth rehearsal explicitly enables local Supabase TOTP enrollment/verification and exercises:

1. registration by email OTP;
2. verified customer account access;
3. TOTP enrollment;
4. real TOTP challenge/verification;
5. scoped `others` session revocation while retaining the current session;
6. explicit factor-removal confirmation;
7. normal customer sign-out;
8. repeat mobile email-OTP sign-in with responsive account/security layout.

The test waits out the last few seconds of a TOTP window before generating a code to avoid a boundary-time flake without weakening verification.

## UI/accessibility

The customer account uses a wider responsive shell for the security workspace. Security buttons retain their own primary/secondary/danger styles rather than inheriting the old generic account button rule. Keyboard focus receives a visible outline, and the existing mobile rehearsal must continue to fit the account page within a 375 px viewport.

## What this proves

A passing exact-head CI and isolated customer-auth browser run proves the customer account mounts the existing TOTP/session manager behind verified customer configuration and identity, and that the actual local Supabase email-OTP + TOTP + session-revocation + factor-removal flow works without exposing the transient setup secret to logs/storage.

## What this does not prove

This does not:

- designate or enable a production customer Auth environment;
- enable a new primary auth provider;
- make client MFA success sufficient for broker/live-execution authorization;
- activate broker credentials, market-data entitlements or live order submission;
- replace production Auth/session monitoring, recovery or incident-response acceptance.

Production customer Auth remains gated by the explicitly approved production environment/configuration and the existing production acceptance requirements.
