# NIVEDGE Current Working Checkpoint

Date: 2026-10-06  
Gate: 4 — Development Foundation  
Primary focus: Paper Trading user workflow  
Project separation: NIVEDGE only; PlaceAI resources are forbidden.

## Latest merged baseline

- Main includes the India-first trader/Options UX and the Paper Trading domain foundation.
- Main includes retry-safe paper repository/CAS contracts, application service, market quote freshness, entry/exit fill decisions, single-read market evaluation, non-applying open/close proposals, execution-friction/accounting, setup snapshots, journal persistence contracts, detail/list read models, route-state presentation and the owner-scoped Paper Trade read loader.
- PR #134 is merged as `beca0b64a7bce3cfe78e2954ee19d6d716712021` and adds the single verified server identity -> Paper Trade read-scope adapter.
- Durable persistence remains disabled because issue #16 is unresolved.

## Current branch

`feature/paper-trade-routes-v2`

This branch mounts:

- `/paper-trades`
- `/paper-trades/[requestId]`

while keeping the current production read source fail-closed as:

`persistence_unavailable / environment_unverified`

## Route safety design

- Persistence availability is checked before authentication and before clock access.
- Current unavailable routes do not activate Supabase Auth.
- Future ready routes obtain a cryptographically verified server identity.
- Owner scope is created only through `createPaperTradeReadScopeFromVerifiedIdentity`.
- User ownership never comes from query strings, route parameters, client state or hard-coded IDs.
- Unknown/cross-user detail IDs remain non-leaky `not_found` through repository/read-loader scoping.
- No fake repositories, sample trades, fabricated P&L or broker execution are mounted.
- Exact safety copy remains `PAPER / SIMULATED — NO BROKER EXECUTION`.

## User-facing changes in current branch

- Primary navigation adds `Paper Trades`.
- Paper Trades list/detail routes reuse the existing list/detail/route-state components.
- Real list rows have a `View details` link to the owner-scoped detail route.
- Dedicated loading/error states do not imply a fill, position mutation or broker order.
- A future ready-but-unauthenticated state shows `Sign in to view your Paper Trades.` without changing any trade state.

## Verification added in current branch

- `scripts/test-paper-trade-routes.mjs`
  - persistence-first gate;
  - no Auth/clock access while storage is unverified;
  - verified-owner scope only;
  - authentication-required state;
  - detail not-found masking;
  - lazy Auth runtime loading;
  - no fake/in-memory production persistence;
  - no URL/query ownership;
  - navigation and shared route-state wiring.
- CI runs the new route test.
- India-language guard now audits Paper Trades routes/components and fixes its whitespace-normalization regex.

## Production blocker

Issue #16: the known Supabase project previously associated with NIVEDGE contains PlaceAI artifacts and must not be used.

Do not enable durable Paper Trade persistence/Auth until a dedicated NIVEDGE-only environment is verified and migrations/RLS/access control are rehearsed safely.

## Next execution after this branch

1. Run full CI, TypeScript, production build and runtime smoke.
2. Deploy Cloudflare PR preview.
3. Browser-QA `/paper-trades`, `/paper-trades/<id>`, `/trader`, `/options`, `/healthz` on desktop/mobile.
4. Confirm the mounted route shows the honest unavailable state and does not trigger fake Auth/persistence behavior.
5. Merge if clean.
6. Verify stable Cloudflare production deployment.
7. Continue independent Stage 4 work that does not require the blocked database; do not activate persistence until issue #16 is resolved.
