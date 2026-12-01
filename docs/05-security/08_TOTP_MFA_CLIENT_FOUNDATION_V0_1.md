# TOTP MFA Client Foundation v0.4

Date: 2026-09-04
Updated: 2026-12-01
Gate: 4 — Development Foundation
Status: SERVER + FEATURE-GATED CUSTOMER UI FOUNDATION IMPLEMENTED; RECOVERY NOT ACTIVATED

## Purpose
Provide a narrow TOTP factor-management boundary for Supabase Auth without treating client verification as final authorization evidence.

## Implemented operations
- begin and cancel transient TOTP enrollment, cleaning abandoned unverified TOTP factors before a new setup begins;
- challenge and verify a six-digit TOTP code;
- list verified TOTP factors and current/next assurance level;
- elevate returning AAL1 sessions to AAL2 using a selected verified authenticator;
- support multiple verified authenticators without assuming provider return order;
- remove a verified authenticator only from an AAL2 session, only when another verified authenticator remains, and through a deterministic single-removal candidate so concurrent requests from the same factor snapshot converge on one factor;
- revoke current, other or all Auth sessions through explicit confirmation.

The customer UI is feature-gated by the dedicated Nivedge Auth configuration. The Supabase Auth service, not Nivedge application tables, owns factor material.

## Secret-handling boundary
Enrollment returns shared-secret material because the user must place it in an authenticator app. These values are ephemeral authentication secrets and must:
- stay in transient UI memory;
- never be logged;
- never enter analytics or error telemetry;
- never be persisted to Nivedge application tables, localStorage or sessionStorage;
- never be embedded into Nivedge-controlled URLs.

## Abandoned enrollment cleanup
A browser can close or reload after Supabase creates an unverified TOTP factor but before verification. Those pending factors are not authentication credentials yet, but leaving them indefinitely can cause friendly-name conflicts or consume the provider's enrolled-factor allowance. Before Nivedge begins a new enrollment, the user-scoped server client lists factors and removes only factors whose provider type is TOTP and whose status is unverified.

The cleanup runs only after the existing AAL2 gate for accounts that already have a verified factor. Verified factors are never selected by this cleanup path. If listing or cleanup fails, the new enrollment fails closed instead of creating additional pending state.

## Authorization boundary
Successful browser MFA verification is not authorization evidence by itself. High-risk server workflows re-resolve verified JWT claims using `getClaims()`, check resource capability, then enforce the Nivedge AAL2/AMR freshness policy.

## Last-factor boundary
Normal account settings cannot remove the final verified authenticator. Both the server action and UI fail closed when only one verified factor remains. Users must add and verify a backup authenticator before another factor can be removed.

The removal policy also addresses concurrent requests. For any observed multi-factor snapshot, the server derives exactly one deterministic removal candidate from the verified factor IDs. Requests for any other factor fail and require a refreshed snapshot. Therefore two requests that race against the same factor set can target only the same provider factor rather than deleting two different authenticators.

This is intentionally different from lost-device recovery. Recovery can change the account's trust root and therefore requires a separately designed identity-proofing/support policy; it is not implemented as a convenience toggle.

## MVP factor decision
TOTP is the default high-risk second factor. Phone/SMS MFA is not enabled as the default sensitive-action factor because of SIM-swap risk. Primary login/sign-up provider policy remains separately controlled.

## Deliberately deferred
- lost-authenticator recovery/support policy and identity proofing;
- compulsory-versus-opt-in MFA policy by user class;
- RLS-level AAL2 restrictions on future high-risk mutation tables;
- live execution integration.

## Verification
The disposable browser rehearsal first abandons an enrollment by reloading the page, proves the same label can start again after server cleanup, cancels that setup, then enrolls primary and backup authenticators, signs in from a fresh mobile session, selects the backup factor for AAL2 elevation, verifies that exactly one server-approved removal candidate is actionable, removes it, and proves the remaining authenticator is protected. A dedicated pure-policy test verifies provider-order independence, single-candidate convergence for concurrent requests, stale-request rejection and serial termination with one factor. Source-contract tests independently require the server-side guards.
