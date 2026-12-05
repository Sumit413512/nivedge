# NIVEDGE Pre-Launch Infrastructure Audit — 2026-12-06

## Purpose

Record the exact infrastructure state before purchasing/activating a public NIVEDGE domain. This is an evidence checkpoint, not production acceptance.

## Canonical source

- Repository: `Sumit413512/nivedge`
- Audited main: `af50ca34f320303f7acf4fa7be373ef75c299117`
- Main CI and Cloudflare Development were green at the preceding checkpoint.
- Production hosting is not designated.

## GitHub

- Repository source and CI are active.
- Existing governance includes CI, CODEOWNERS, PR workflow, dependency checks and product/browser rehearsals.
- Main/ruleset enforcement remains tracked by issue #8 and is not considered closed by source-level policy files alone.

## Cloudflare

- Cloudflare Workers is the verified development path.
- Pull requests use Cloudflare Preview with health/security/private-budget/WebSocket probes.
- Merged `main` deploys the stable development Worker and probes it.
- `wrangler.jsonc` explicitly configures development/preview Worker behavior and observability.
- No production custom-domain environment, production rollback ownership or production acceptance record exists yet.
- The stable workers.dev route must not be relabelled as production.

## Vercel

- A historical `nivedge` Vercel project exists.
- Source `vercel.json` has Git deployment disabled.
- Historical Vercel deployments are behind current main and are not a current release dependency.
- Existing Vercel environment configuration must be treated as historical until Vercel is explicitly selected again; do not use it to infer current production secret policy.

## Supabase

- Dedicated project: `NIVEDGE Development` / `pnnnujpxugsuiqmcatcz`, region `ap-south-1`.
- Management-plane project metadata reports `ACTIVE_HEALTHY`.
- Direct database tooling currently fails PostgreSQL `28P01` authentication for the database inspection path.
- Security/performance/health project checks are currently unavailable, so an empty findings list is **not** a clean assessment.
- The hosted `broker-zerodha` Edge Function is active, but deployed `index.ts` and `core.ts` do not exactly match repository main. The repository includes newer read-only Option Chain support.
- Hosted broker source must not be updated until database access is restored and schema/role prerequisites can be verified.
- Production Auth/persistence remains unselected and tracked by issue #16.

## Broker Edge Function security boundary

The inspected route model intentionally keeps platform JWT verification disabled at the function gateway because the provider OAuth callback cannot present a Supabase user JWT. Protected actions compensate explicitly:

- account actions validate user identity/claims;
- sensitive connect/disconnect/read paths require fresh AAL2/TOTP evidence;
- the market stream additionally validates exact origin and an authenticated stream token;
- callback state is short-lived/single-use and database-bound;
- broker credential material stays server-side/encrypted;
- live order submission remains absent/disabled.

This finding does not waive hosted source-parity or database verification requirements.

## Render

Render account access exposes more than one workspace. The connector requires explicit workspace selection before service inspection. No Render service is therefore asserted to belong to NIVEDGE at this checkpoint. Do not mutate either workspace based on inference.

## Duplication / maintainability audit

Repository tree inspection found only two exact duplicate blobs, both deliberate Supabase migration/review mirrors. A meaningful helper duplication was found across background-alert/watchlist modules (hashing, canonical JSON hashing and opaque-reference validation) and is being remediated in PR #406 with a regression guard.

Large security/domain modules remain candidates for later structural review, but they must not be split merely to reduce line count where separation could weaken reviewed boundaries.

## Domain status

A NIVEDGE custom domain purchase is not verified at this checkpoint.

A domain may be purchased and held without making the product public. Do not point apex or `www` at a development Worker/preview. Production DNS activation requires:

1. selected production hosting target;
2. production Auth/persistence acceptance;
3. production secret custody and rollback;
4. canonical apex/`www` decision;
5. TLS/HSTS/security-header verification;
6. production health/private-route/browser acceptance;
7. legal/provider/data-right gates appropriate to the enabled launch scope.

## Current blockers

- #6 legal/SEBI operating-model signoff;
- #7 production hosting/provider/broker/market-data evidence;
- #8 enforceable GitHub main protection;
- #16 production Auth/persistence and database acceptance;
- Supabase database inspection access;
- hosted broker Edge Function source parity after database prerequisites are verified.

## Release position

**FAIL / NOT READY FOR PUBLIC DNS ACTIVATION.**

Domain acquisition itself is not blocked. Public production activation is blocked until the critical environment, authorization, legal/provider and operations gates above are closed or formally accepted where non-critical.
