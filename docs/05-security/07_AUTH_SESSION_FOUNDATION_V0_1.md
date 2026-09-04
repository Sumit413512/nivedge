# Auth / Session Foundation v0.1

Date: 2026-09-04
Gate: 4 — Development Foundation

## Implemented
- Next.js 16 root `proxy.ts` exists only for future authenticated product route families; current public marketing/evidence routes are excluded.
- Request-scoped Supabase SSR session refresh uses `@supabase/ssr` with the browser-safe publishable key.
- The proxy calls `supabase.auth.getClaims()` and never trusts `getSession()` for identity.
- Any session-refresh response is marked `Cache-Control: private, no-store` to prevent shared-cache leakage.
- Server identity helpers return only cryptographically verified claims and expose assurance level plus server-controlled app metadata.
- Capability resolution is a resource-aware interface. No client-supplied role string is authoritative.
- Repository interfaces separate the eventual public expert projection from internal compliance records and keep opportunity/evidence access behind typed persistence boundaries.

## Deliberately not implemented yet
- Login/signup UI and provider selection.
- Passwordless/password/OAuth policy.
- MFA/step-up workflow.
- Auth email template mutation.
- User profile persistence, because M001 remains draft-only.
- Database-backed capability resolver.
- Live broker connection or execution actions.

## Security rationale
Current Supabase SSR guidance for Next.js recommends request-specific clients, Proxy-based token refresh, `getClaims()` to protect pages/data, and applying cache headers emitted during cookie rotation. The implementation follows those boundaries without introducing privileged Supabase credentials.

## Verification
CI contains a static auth-foundation invariant check in addition to TypeScript/build/runtime smoke checks. Product authorization remains incomplete until database membership/RLS and high-risk step-up authentication are implemented and tested.
