# TOTP MFA Client Foundation v0.1

Date: 2026-09-04
Gate: 4 — Development Foundation
Status: SERVICE BOUNDARY IMPLEMENTED; UI / ENROLLMENT NOT ACTIVATED

## Purpose
Provide a narrow browser-side adapter for Supabase TOTP enrollment, challenge and verification without making client success an authorization decision.

## Implemented operations
- begin TOTP enrollment;
- create a challenge for a factor;
- verify a six-digit TOTP code;
- list verified TOTP factors;
- read current/next authenticator assurance level.

The adapter uses the browser-safe Supabase publishable configuration only. It has no service-role or secret-key dependency.

## Secret-handling boundary
Enrollment returns QR material, `otpauth` URI and shared secret because the user must place that secret in an authenticator app. These values are ephemeral authentication secrets and must:
- stay in transient UI memory;
- never be logged;
- never enter analytics or error telemetry;
- never be persisted to Nivedge application tables/localStorage;
- never be embedded into URLs controlled by Nivedge beyond the Supabase-provided enrollment representation.

The Supabase Auth service, not Nivedge application tables, owns factor material.

## Authorization boundary
Successful client `mfa.verify()` is not authorization evidence by itself. Every high-risk server workflow re-resolves verified JWT claims using `getClaims()`, checks resource capability, then enforces the Nivedge AAL2/AMR freshness policy.

## MVP factor decision
TOTP is the default high-risk second factor. Phone/SMS MFA is not enabled as the default sensitive-action factor. Primary login/sign-up provider selection remains a separate UX/security decision.

## Deliberately deferred
- factor enrollment/challenge screens;
- factor unenrollment and recovery UX;
- recovery/support policy for lost authenticators;
- compulsory-versus-opt-in MFA policy by user class;
- RLS-level AAL2 restrictions on future high-risk mutation tables;
- live execution integration.

Factor removal is specifically deferred because removing the last usable factor is a recovery/security workflow, not a simple settings toggle.
