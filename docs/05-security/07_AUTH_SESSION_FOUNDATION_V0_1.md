# Auth / Session Foundation v0.2

Date: 2026-09-04
Gate: 4 — Development Foundation

## Implemented
- Next.js 16 root `proxy.ts` exists only for future authenticated product route families; current public marketing/evidence routes are excluded.
- Request-scoped Supabase SSR session refresh uses `@supabase/ssr` with the browser-safe publishable key.
- The proxy calls `supabase.auth.getClaims()` and never trusts `getSession()` for identity.
- Any session-refresh response is marked `Cache-Control: private, no-store` to prevent shared-cache leakage.
- Server identity helpers return only cryptographically verified claims and expose assurance level, signed AMR authentication-method evidence and server-controlled app metadata.
- Capability resolution is a resource-aware interface. No client-supplied role string is authoritative.
- Repository interfaces separate the eventual public expert projection from internal compliance records and keep opportunity/evidence access behind typed persistence boundaries.

## High-risk step-up policy
Current Supabase Auth documentation encodes MFA state in the signed JWT `aal` claim and authentication-method history in the signed `amr` claim. `aal2` means an additional factor was verified; AMR entries include authentication method and timestamp, ordered most-recent first.

Nivedge MVP therefore freezes TOTP as the high-risk step-up factor. Phone MFA is not used as the default sensitive-action factor because of SIM-swap exposure. The first-factor login method remains a separate UX/provider decision.

Freshness requirements:
- `execution.confirm_live`: AAL2 + latest AMR method `totp` within 300 seconds;
- broker connect/disconnect: AAL2 + recent TOTP within 600 seconds;
- compliance approve/suspend: AAL2 + recent TOTP within 600 seconds;
- performance claim publication: AAL2 + recent TOTP within 600 seconds;
- expert research publication: AAL2 + recent TOTP within 900 seconds.

`execution.create_intent` deliberately does not satisfy or trigger final execution authorization. The final live confirmation boundary performs the stronger check.

JWT `iat` is not treated as reauthentication freshness because session/token refresh can advance issuance time without proving a new MFA challenge. A bounded 30-second future clock-skew tolerance is permitted for AMR timestamps.

## Deliberately not implemented yet
- Login/signup UI and primary provider selection.
- TOTP enrollment/challenge UI.
- Auth email template mutation.
- User profile persistence, because M001 remains draft-only.
- Database-backed capability resolver.
- RLS-level AAL restrictions for future high-risk mutation tables.
- Live broker connection or execution actions.

## Security rationale
Current Supabase SSR guidance for Next.js recommends request-specific clients, Proxy-based token refresh, `getClaims()` to protect pages/data, and applying cache headers emitted during cookie rotation. Current Supabase MFA guidance defines AAL2 and AMR as signed authorization inputs and recommends enforcing MFA beyond the frontend. The implementation follows those boundaries without introducing privileged Supabase credentials.

## Verification
CI checks that verified identity preserves `amr`, that high-risk policy requires AAL2/TOTP, that live execution confirmation keeps the 5-minute freshness window, and that JWT `iat` cannot drift into the step-up freshness rule. TypeScript/build/runtime smoke checks remain mandatory.
