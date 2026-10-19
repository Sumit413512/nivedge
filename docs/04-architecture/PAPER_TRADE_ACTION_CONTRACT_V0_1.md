# Paper Trade Action Contract v0.1

Date: 2026-10-06  
Gate: 4 — Development Foundation  
Primary scope: user-triggered Paper Trade actions  
Status: non-applying contract; durable persistence remains disabled.

## Purpose

The mounted Paper Trades read routes now have a safe contract for future user actions without enabling persistence, market execution or broker execution.

This slice deliberately separates **user intent** from **state mutation**.

The flow is:

`verified user action -> owner-scoped aggregate lookup -> action policy -> existing service/proposal layers -> CAS persistence (future verified environment only)`

This slice stops at the action-policy result.

## User actions

The public user-action vocabulary is intentionally small:

- `start`
- `cancel`
- `close`

System transitions such as expiry and market-fill opening are not exposed as direct user actions.

### Status policy

- `draft` -> Start, Cancel
- `awaiting_market_data` -> Cancel
- `active` -> Close
- `completed` -> no user mutation
- `cancelled` -> no user mutation
- `expired` -> no user mutation

Invalid combinations return an explicit `not_allowed` result rather than attempting a transition.

## Deterministic action envelope

Every action is represented by:

- `actionId`
- `requestId`
- `action`
- `requestedAt`

`actionId` is intended to become the mutation ID when the action is later applied.

`requestedAt` is part of the semantic operation. It must remain stable across retries. A route/action layer must not generate a new timestamp for the same retry because prepare/cancel operation fingerprints already include their timestamps.

The resolver copies, validates and freezes the envelope after the persistence/authentication gates and before the asynchronous aggregate lookup. Lookup scope and action planning use that same snapshot. Caller mutation during repository work cannot change the action, request, timestamp or retry identity. Caller-owned input remains mutable and is not overwritten.

## Action mapping

### Start

`start` maps to the existing prepare transition:

- mutation ID = action ID
- `preparedAt` = requestedAt

It does not create a simulated fill or position.

### Cancel

`cancel` maps to the existing cancel transition:

- mutation ID = action ID
- `cancelledAt` = requestedAt

### Close

`close` does **not** create a close mutation directly.

It returns `market_evaluation_required` with:

- mutation ID
- request ID
- `exitReason = manual`
- requestedAt

A future applying controller must then use the existing single-read exit market evaluation and non-applying close proposal before the retry-safe service/CAS boundary can change state.

This prevents a UI click from inventing an exit price.

## Verified owner scope

`createPaperTradeMutationScopeFromVerifiedIdentity` converts:

- cryptographically verified server identity; and
- route request ID

into the narrow mutation scope:

- verified `userId`
- `requestId`

Email, app metadata and other claims are deliberately dropped.

The request ID is a lookup key, not an authorization source.

## Resolver ordering

`resolvePaperTradeUserAction` follows this strict sequence:

1. persistence availability gate;
2. verified identity;
3. validated immutable action snapshot;
4. owner-scoped aggregate lookup using the snapshot request ID;
5. runtime aggregate validation;
6. state-based action planning from the same snapshot.

While persistence remains `environment_unverified`, the resolver returns before Auth or repository access.

When authentication is absent, it returns before repository access.

For an authenticated ready source, malformed actions fail before repository lookup, including when the requested record would be missing. This does not activate a mutation or market-data read.

Unknown and cross-user request IDs remain non-leaky `not_found` results.

## Non-applying boundary

The action policy/resolver performs no:

- `compareAndSet`;
- repository mutation;
- market quote read;
- Supabase/database call;
- browser/user-ID ownership lookup;
- automatic retry;
- timer/polling;
- broker call;
- live trading.

The existing application service and proposal layers remain the only valid route toward a future mutation.

## Persistence blocker

Issue #16 remains authoritative.

The known Supabase environment containing PlaceAI artifacts must not be used for NIVEDGE. No Paper Trade write route may be enabled until a dedicated NIVEDGE-only persistence/Auth environment is verified and its migrations/RLS/access controls are rehearsed safely.

## Regression coverage

`scripts/test-paper-trade-action-contract.mjs` verifies:

- deterministic/frozen action envelopes;
- state-to-action allowlist;
- Start -> prepare mapping;
- Cancel -> cancel mapping;
- Close -> market-evaluation-required mapping;
- terminal states expose no mutation;
- persistence gate runs before Auth/repository;
- unauthenticated resolution runs before repository access;
- verified owner mutation scope drops unrelated claims;
- cross-user IDs remain non-leaky not-found;
- corrupt repository owner scope fails closed;
- manual Close does not create a fill or mutate a position;
- no persistence/provider/broker/time/random side effects exist in this contract.
