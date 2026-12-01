# Account Security / Primary Auth Method Gate v0.5

Date: 2026-09-26
Updated: 2026-12-01
Gate: 4 — Development Foundation

## Frozen now
- Supabase Auth is the identity layer.
- Request identity uses verified claims, not cookie-loaded session data as authorization evidence.
- TOTP/AAL2 is the MVP step-up mechanism for high-risk actions.
- Live execution confirmation requires fresh TOTP under the Nivedge step-up policy.
- Users need MFA factor-management and scoped session-revocation capabilities.
- Returning sessions may elevate from AAL1 to AAL2 using an explicitly selected registered authenticator.
- A new TOTP enrollment cleans only abandoned unverified TOTP factors after any required AAL2 gate, preventing stale setup state from accumulating.
- Removing the last verified authenticator is not a normal settings action; a verified backup must remain.
- Normal settings expose one deterministic server-approved removal candidate per verified factor snapshot so concurrent requests cannot select different factors from the same state.
- When verified MFA exists, remote/global session revocation requires AAL2; local sign-out remains available at AAL1.
- Session revocation semantics are explicit: current (`local`), other (`others`) and all (`global`).

## Not frozen
Primary sign-in method/provider policy remains independently configurable. Customer email-code Auth exists behind the dedicated Nivedge feature gate and disposable rehearsal, but that does not authorize enabling additional providers or production environments.

Lost-authenticator recovery is also not frozen. It requires an identity-proofing/support policy before implementation because it can replace the account's trust root.

## Implementation boundary
- The feature-gated customer account-security route supports verified factor listing, transient enrollment, enrollment verification, explicit multi-factor selection for session step-up, protected factor removal and scoped session revocation.
- Additional authenticator enrollment requires an already elevated AAL2 session when a verified factor exists.
- Before a new enrollment is created, the server removes only user-owned unverified TOTP factors; cleanup failure blocks the new enrollment and verified factors are never included.
- Enrollment verification confirms the submitted factor belongs to the current account, is pending TOTP and results in both a verified factor and AAL2.
- Factor removal requires AAL2, requires the selected factor to belong to the account, fails closed when it is the only verified authenticator, and requires the selected factor to match the deterministic removal candidate for the current factor snapshot.
- If verified MFA exists, `others` and `global` session revocation require AAL2; `local` sign-out intentionally does not, preventing the security UI from trapping an AAL1 user in the current session.
- Client controls mirror those server rules but are not trusted as the authorization boundary.
- Production activation remains gated by assigned Auth configuration and release controls. No broker or live-execution activation is implied by these account controls.

## Security notes
TOTP enrollment secrets remain transient UI state only and are prohibited from application storage, logging and analytics. Client MFA success is not final authorization evidence; protected server actions re-check signed AAL/AMR plus resource capability. Session revocation never exposes access or refresh tokens.

Normal settings intentionally cannot solve lost-device recovery. Recovery must be designed separately with anti-takeover controls rather than weakening factor-removal rules.
