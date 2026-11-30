# Account Security / Primary Auth Method Gate v0.2

Date: 2026-12-01
Gate: 4 — Development Foundation

## Frozen now
- Supabase Auth is the identity layer.
- Request identity uses verified claims, not cookie-loaded session data as authorization evidence.
- TOTP/AAL2 is the MVP step-up mechanism for high-risk actions.
- Live execution confirmation requires fresh TOTP under the Nivedge step-up policy.
- Users need MFA factor-management and scoped session-revocation capabilities.
- Session revocation semantics are explicit: current (`local`), other (`others`) and all (`global`).

## Not frozen
Primary sign-in method/provider configuration is intentionally unresolved. The source contract defaults to zero configured methods and does not assume password, email OTP, magic link, phone OTP, OAuth or SAML is enabled in the assigned Supabase project.

## Implementation boundary
- Account-security presentation components may be built now.
- TOTP enrollment/challenge/verification/factor removal and session-revocation adapters are implemented.
- A reusable account-security manager now orchestrates those adapters with explicit confirmations and transient enrollment state.
- No public sign-in CTA/form/provider button should be shipped until provider configuration and UX are verified.
- Protected account security controls may mount only when the route has passed the verified customer-auth configuration gate and the server has verified the signed-in customer identity.
- The public customer account now mounts the reusable manager only behind that gate and describes its verified primary method as email OTP. The provider-neutral global `configuredPrimaryAuthMethods` source contract remains empty; this route-specific descriptor does not silently enable another provider.
- The isolated customer-auth rehearsal must exercise real TOTP enrollment/verification, scoped session revocation and factor removal against Supabase before this mount is accepted.
- Development/stable environments where customer Auth is not configured continue to fail closed rather than exposing the account route.

## Security notes
TOTP enrollment secret/URI/QR material remains transient UI state only and is prohibited from application storage, logging and analytics. Client MFA success is not final authorization evidence; protected server actions re-check signed AAL/AMR plus resource capability. Session revocation never exposes access or refresh tokens.
