# Paper Trading Command Planner v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Persistence-neutral command planning candidate. No database or external execution is enabled.

## Purpose

This layer gives NIVEDGE one consistent application boundary for paper-trading mutations.

The domain already knows how to:
- create a paper-follow request;
- prepare it for market data;
- cancel or expire a pre-fill request;
- open a paper position from explicit simulated fill evidence;
- mark an open position;
- close an open position from explicit simulated exit evidence.

The repository already knows how to:
- atomically store request + position;
- enforce optimistic revision compare-and-set;
- recognize exact mutation replay;
- reject stale writes.

The command planner connects these layers without adding hidden side effects.

## Why planning and execution are separate

A command planner returns a complete `PaperTradingMutation`.

That planned mutation contains:
- one explicit `mutationId`;
- exact user/request identity;
- exact expected aggregate revision;
- exact next request snapshot;
- exact next position snapshot.

The mutation can then be passed to `applyPaperTradingMutation`, which delegates only to the repository `compareAndSet` contract.

This separation matters for retries.

If a caller retries the exact same planned mutation after the first commit succeeded, the repository can return `already_applied` instead of creating a second state transition.

The planner never creates mutation IDs or timestamps. Those values are supplied by the caller.

## Supported command planners

### Create

`planCreatePaperTradingMutation`

- validates and normalizes a new paper-follow request;
- produces `expectedRevision: null`;
- produces draft request + no position;
- cannot silently overwrite an existing request.

### Prepare

`planPreparePaperTradingMutation`

- accepts a validated current aggregate;
- requires the current request to be `draft`;
- produces `awaiting_market_data`;
- binds the current aggregate revision.

### Cancel

`planCancelPaperTradingMutation`

- delegates to the domain cancellation transition;
- permits only pre-position cancellation;
- retains explicit `cancelledAt`;
- binds the current aggregate revision.

### Expire

`planExpirePaperTradingMutation`

- delegates to the domain expiry transition;
- permits only pre-position expiry;
- requires `expiredAt >= expiresAt`;
- binds the current aggregate revision.

### Open

`planOpenPaperTradingMutation`

- requires no existing position;
- delegates fill/request/plan validation to `openPaperPosition`;
- requires explicit supplied simulated entry evidence;
- produces active request + open position atomically;
- does not fetch or invent market data.

### Mark

`markPaperTradingAggregate`

- is read-only;
- revalidates the aggregate;
- requires an open position;
- delegates P&L and stop/target observation to the paper domain;
- returns the aggregate revision alongside the mark;
- performs no persistence mutation.

### Close

`planClosePaperTradingMutation`

- requires an existing open position;
- delegates exit evidence and realized P&L validation to `closePaperPosition`;
- produces completed request + closed position atomically;
- never closes from stop/target observation alone.

## Concurrency behavior

Two commands may be planned from the same aggregate revision.

Example:
- command A plans an open from revision 2;
- command B plans a cancel from revision 2.

If command A commits first:
- aggregate becomes revision 3;
- command B still expects revision 2;
- command B returns `conflict`;
- it does not overwrite or remove the position.

This is optimistic concurrency control.

## Idempotent retry

The exact same planned mutation may be executed again.

If it already committed:
- repository returns `already_applied`;
- revision does not increment again;
- no duplicate position or close event is created.

A reused `mutationId` with different mutation data remains invalid.

## Runtime validation

Every planner revalidates the supplied aggregate before using it.

The planner rejects:
- non-positive or unsafe aggregate revisions;
- malformed persisted request snapshots;
- malformed persisted position snapshots;
- impossible lifecycle transitions;
- invalid entry/exit evidence;
- invalid plan direction/quantity/levels;
- mark/close without an open position.

## Side-effect boundary

The command planner contains no:
- `Date.now`;
- random ID generation;
- HTTP fetch;
- Supabase client;
- database mutation;
- broker submission;
- queue/timer execution;
- market-data lookup.

It is a deterministic application layer over supplied inputs.

## Database boundary

Issue #16 remains authoritative.

A future durable adapter may implement the same repository interface only after a dedicated NIVEDGE-only persistence environment is verified.

This planner must not be connected to PlaceAI resources.

## Verification

`test:paper-trading-commands` covers:
- create planning;
- prepare planning;
- exact create replay;
- exact prepare replay;
- open planning;
- competing same-revision CAS conflict;
- mark-to-market P&L;
- close planning;
- exact close replay;
- cancel planning;
- exact-cutoff expiry planning;
- invalid aggregate revision rejection;
- mark-without-position rejection;
- source guard against hidden time/random/provider/database activation.
