# Customer MFA Sign-in Gate v0.1

Date: 2026-12-10 IST  
Status: implemented on `codex/auth-mfa-session-gate`; production customer Auth remains disabled.

## Problem

NIVEDGE already supported passwordless email-code authentication, native provider CAPTCHA,
server-managed sessions, optional TOTP enrollment, explicit factor removal rules and local/other/global
session revocation. An account with a verified TOTP factor could still complete a new email-code sign-in
at AAL1 and reach the protected Dashboard before explicitly raising that session to AAL2.

## Official-product benchmark

The benchmark is behavioral, not a visual copy:

- Zerodha Kite uses a primary login followed by App Code or external TOTP and documents recovery for
  lost authenticators: <https://support.zerodha.com/category/trading-and-markets/general-kite/login-credentials-of-trading-platforms>.
- Groww documents a session PIN plus OTP on a new device/browser and keeps onboarding inside a
  controlled first-party flow: <https://groww.in/p/security>.
- Upstox exposes TOTP setup/reset and explicit logout of other/all sessions in its account controls:
  <https://upstox.com/help-center/my-account/login/>.
- INDmoney's first-party connection model keeps credentials on the provider page, uses explicit consent,
  short-lived scoped tokens and immediate revocation: <https://www.indmoney.com/mcp>.

NIVEDGE adopts the common security principles while preserving its current paper/simulated-only scope.
It does not imitate competitor branding, add an unreviewed PIN/password store, or accept broker credentials.

## Implemented flow

1. Email OTP verification establishes the signed provider session.
2. The server reads the signed assurance state and the account's verified TOTP factors in parallel.
3. If no verified factor exists, the existing passwordless flow continues.
4. If a verified factor exists and the session is below AAL2, the user is sent to
   `/sign-in/verify` with a same-site validated return path.
5. The server accepts only a bounded owned factor ID and six-digit TOTP, creates a provider challenge,
   verifies it and confirms signed AAL2 before redirecting.
6. Dashboard and Admin independently repeat the signed assurance/factor gate, so direct navigation cannot
   bypass the second step.

## Failure and privacy behavior

- Provider assurance/factor inspection failure closes the workspace; post-OTP inspection failure signs out
  the local session.
- The unavailable-state page offers an explicit local-session reset instead of leaving the user trapped.
- Unknown, unowned, unverified and malformed factor IDs are rejected.
- TOTP values and factor setup secrets are not written to localStorage, sessionStorage, product tables,
  analytics or logs.
- Return paths reuse the existing same-origin validator and reject API, development and auth-loop targets.
- Protected-acceptance email allowlisting remains enforced before the MFA challenge.
- MFA changes session assurance only. It does not authorize market-data rights, broker connectivity,
  live execution, billing or public registration.

## Verification

Local verification and the GitHub branch are pinned to code commit
`2579f594bfba2fab88d4ec8f74ecf2a594e49c27`:

- `npm run typecheck`: pass;
- `npm run build`: pass, including dynamic `/sign-in/verify` route;
- `npm run test:customer-mfa-sign-in`: pass;
- existing customer Auth, account readiness and customer security focused regressions: pass;
- full `npm run verify`: pass;
- secret and NIVEDGE/PlaceAI project-isolation checks: pass inside the full verification run.

Real provider/browser acceptance remains intentionally unclaimed until the designated NIVEDGE Production
Auth environment, two distinct Turnstile widgets, email delivery, controlled ordinary/owner identities and
protected hosted variables are available.
