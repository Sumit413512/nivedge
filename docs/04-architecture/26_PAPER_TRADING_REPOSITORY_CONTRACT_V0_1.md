# Paper Trading Repository Contract v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Persistence-neutral contract implemented in PR #106. No database adapter is enabled.

## Purpose

This slice defines how NIVEDGE must persist a paper-trading lifecycle once a dedicated NIVEDGE database exists.

The core rule is atomicity: a paper-follow request state and its paper position must be committed together as one aggregate. The persistence layer must never save “request active” without the corresponding open position, or “request completed” without the corresponding closed position.

## Aggregate

A paper-trading aggregate contains:

- one validated paper-follow request;
- zero or one paper position;
- one positive integer revision.

The aggregate is user-owned through the request `userId`.

## Compare-and-set

Every mutation carries:

- `mutationId`;
- `userId`;
- `requestId`;
- `expectedRevision`;
- next request snapshot;
- next position snapshot.

`expectedRevision: null` means create only if the request does not already exist.

A positive `expectedRevision` means: apply only if the currently stored aggregate still has exactly that revision.

This is optimistic concurrency control. A stale browser tab or worker cannot silently overwrite a newer paper-trading state.

## Mutation results

The repository returns one of:

- `applied` — the mutation committed atomically;
- `already_applied` — the exact same mutation was previously committed;
- `conflict` — the expected revision no longer matches current state.

A mutation ID that was already applied with different semantic data is rejected rather than being treated as a replay.

## Supported lifecycle in this checkpoint

The repository permits only domain-supported transitions:

1. create:
   - request `draft`;
   - no position;
   - revision 1.

2. prepare:
   - `draft -> awaiting_market_data`;
   - still no position.

3. cancel before a position exists:
   - `draft -> cancelled`; or
   - `awaiting_market_data -> cancelled`;
   - no position may exist;
   - `cancelledAt` must be inside the request window and strictly before `expiresAt`.

4. expire before a position exists:
   - `draft -> expired`; or
   - `awaiting_market_data -> expired`;
   - no position may exist;
   - `expiredAt` must be at or after `expiresAt`.

5. open:
   - `awaiting_market_data -> active`;
   - request and open paper position commit together.

6. close:
   - `active -> completed`;
   - the same open position identity becomes a closed position;
   - request and closed position commit together.

Direct lifecycle skipping such as `awaiting_market_data -> completed` is rejected.

An `active` request cannot transition to `cancelled` or `expired`. Once a paper position exists, it must remain represented until an explicit simulated exit fill closes it. This prevents expiry or cancellation from orphaning an open paper position.

## Immutable identity

After aggregate creation, the following request fields cannot silently change:

- request ID;
- user ID;
- opportunity version;
- creation/expiry window;
- canonical instrument;
- Buy/Sell side;
- quantity;
- order type;
- product type;
- validity;
- configured prices.

Closing a position must preserve its original:

- position ID;
- request ID;
- opportunity version;
- instrument;
- direction;
- quantity;
- entry price;
- open timestamp;
- stop loss;
- target;
- entry fill evidence.

## Runtime revalidation

Stored paper positions are treated as untrusted persistence data.

`validatePaperPositionSnapshot` revalidates:

- canonical instrument;
- direction and quantity;
- entry price/time;
- stop loss and target;
- entry fill provenance;
- closed-position completeness;
- exit fill provenance;
- exit price/time;
- realized P&L;
- realized percentage return.

Realized values are recomputed from fill evidence rather than trusted from stored columns.

## User isolation

Repository reads require both `userId` and request ID.

A request owned by another user is returned as not found.

Cross-user compare-and-set attempts return a masked conflict without revealing the other user's current revision.

This is not a replacement for server authorization or database RLS. It is defense-in-depth at the repository contract.

## In-memory implementation

`InMemoryPaperTradingRepository` exists only for tests and development architecture verification.

It:

- performs no HTTP;
- performs no Supabase calls;
- uses no credentials;
- calls no broker;
- creates no market data;
- applies mutations synchronously in memory;
- returns defensive clones;
- scopes idempotency keys by user;
- models exact CAS behavior expected from a future durable adapter.

It is not production persistence.

## Database boundary

Issue #16 remains authoritative.

Do not implement a Supabase adapter, tables, RLS policies or migrations for this aggregate until a dedicated NIVEDGE-only Supabase environment is verified.

A future database implementation must preserve:

- atomic request + position transaction;
- exact revision CAS;
- mutation-id uniqueness/idempotency;
- owner isolation/RLS;
- domain snapshot validation after reads;
- no PlaceAI resources.

## Verification

`test:paper-trading-repository` covers:

- aggregate creation;
- exact replay;
- mutation-ID payload mismatch;
- user-scoped read/list behavior;
- defensive cloned reads;
- prepare transition;
- timestamped cancel/expiry transitions;
- exact expiry-cutoff behavior;
- active-position cancellation/expiry rejection;
- lifecycle-skip rejection;
- active/open atomic commit;
- stale revision conflict;
- completed/closed atomic commit;
- tampered realized P&L rejection;
- masked cross-user mutation conflict;
- deterministic user listing.

The test repository is additionally source-guarded against provider/database activation.
