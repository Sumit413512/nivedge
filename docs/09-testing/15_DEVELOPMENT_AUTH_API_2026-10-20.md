# Development sign-in and profile API — 2026-10-20

Status: LOCAL AUTH/HTTP AND BROWSER ACCEPTANCE PASSED — DEPLOYMENT VERIFICATION PENDING

This batch follows the [M001 migration/type promotion](14_M001_DEVELOPMENT_PROMOTION_2026-10-20.md). It enables `/development` and `/api/development/profile` only in the dedicated Cloudflare development build. Other builds retain a 404 gate. No production sign-in method, paper persistence, market feed or broker action is enabled.

## Configuration and authorization

`config/development-supabase.json` contains the dedicated project URL and modern **publishable** key, which is public client configuration with no privileged authority. No secret/service-role key is used. Only the development deployment workflow prepares the ignored build-local environment file. CI and preview workflows do not enable the path. The runtime gate requires the exact development environment, dedicated project and canonical development site.

Accounts must be approved through server-controlled `app_metadata.nivedge_development === true`. Anonymous users and user-editable metadata cannot grant approval. Every profile API request revalidates its user with Supabase Auth, then derives ownership from that response. Callers cannot select an owner ID. The database's existing grants and RLS remain the final isolation layer.

Password authentication uses the Supabase SDK and real Auth-issued sessions. SSR session refresh uses the existing verified-claims proxy. Cookies use SameSite=Lax and Secure on deployed production-mode builds. Sign-out requires an explicit button action. Authenticated API responses use `private, no-store` and vary by Cookie. Sign-in forms use Next.js Server Actions and its origin checks; profile mutations additionally require an exact canonical Origin/Host match. Loopback origin is permitted only in the local development process.

## Profile API

GET returns only the current owner's `id`, `display_name` and `updated_at`, or a null profile. POST accepts only `display_name` (null or a trimmed 1–120-character name), rejects unknown fields and bodies above 2048 bytes, and derives `id` from the verified account. Insert/update use the granted columns directly; upsert is avoided because it would also attempt to update ownership. Concurrent first creation may return a safe conflict without an automatic retry. No delete endpoint is exposed.

## Executed acceptance

The [sanitized local HTTP report](development-auth-local-evidence.json) records **52 passed assertions**. These include real server-action sign-in/sign-out, SSR cookie creation, approved/unapproved accounts, invalid password, signed-out denial, owner insert/update, cross-user read/update denial through the Data API, anonymous denial, schema-cache readiness, owner/timestamp injection, invalid/oversized input, wrong/missing origin, session refresh and rejection of the signed-out refresh token. Credentials and tokens are excluded from reports and source.

Browser acceptance additionally verified the actual sign-in form, authenticated profile load, profile-save confirmation and explicit sign-out. The forms were reviewed for labels, focus visibility, loading/error states, minimum control sizes and the shared skip-to-content target using the React checklist. A local request-URL normalization mismatch was repaired by validating canonical host/origin explicitly; the full HTTP suite passed after restarting the development server to load the repaired code.

Fixture accounts are synthetic, confirmed test identities in this dedicated development project, with random one-use passwords and reserved invalid email domains. They are provisioned only for this acceptance workflow, send no email and are signed out before cleanup. No fixtures or credentials are committed. The database schema remains; test profiles/accounts must be explicitly removed after deployed acceptance.

## Verification boundary and recovery

CI runs deterministic development-boundary and payload tests plus the existing full suite; it does not invent a fresh live-Auth pass. The live HTTP suite requires private fixture credentials and an allowlisted local/development destination. Deployed acceptance must repeat the HTTP suite, verify Secure cookie attributes, confirm preview gating, then remove fixtures and inspect advisors.

Sign-out clears/revokes the current refresh session. Existing access JWTs can remain valid until expiry under Supabase's token model; this batch does not claim instant global access-token revocation or high-risk execution authorization. Default-deny capabilities and TOTP step-up requirements remain intact.

Rollback is the prior application deployment and removal of the development build preparation step; it does not remove M001 or consent evidence. Production rollout, real account onboarding, legal/provider decisions and paper/broker persistence remain separate gates. Gate 4 stays open.
