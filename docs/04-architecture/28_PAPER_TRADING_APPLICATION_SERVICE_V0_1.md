# Paper Trading Application Service v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Implementation candidate; no database adapter or market-data executor is enabled.

## Purpose

This slice adds the thin application layer between a caller and the existing paper-trading domain/repository contracts.

The service coordinates:

1. user-scoped aggregate lookup;
2. deterministic command identity;
3. already-applied replay lookup;
4. domain command planning;
5. one compare-and-set mutation attempt;
6. explicit result propagation.

It does not create market data, fills, timestamps, broker orders or database connections.

## Why the replay receipt is required

A simple service implementation could do:

1. load current aggregate;
2. plan transition;
3. compare-and-set.

That works on the first request but breaks a retry after success.

Example:

- revision 1 is `draft`;
- prepare mutation applies and creates revision 2 `awaiting_market_data`;
- the HTTP response is lost;
- the caller retries the same mutation ID;
- loading revision 2 and trying to plan `draft -> awaiting_market_data` again is no longer valid.

Therefore an application-level retry must check whether the mutation was already applied before it tries to plan against the newer aggregate.

## Operation fingerprint

Every planned mutating command now carries a versioned operation fingerprint:

`paper-trading-operation-v1:...`

The fingerprint represents the semantic user request and is independent of aggregate revision and mutation ID.

Examples of fingerprinted inputs include:

- create: normalized paper request;
- prepare: requested prepare timestamp;
- cancel: cancellation timestamp;
- expire: expiry timestamp;
- open: position ID, paper plan and entry-fill evidence;
- close: exit-fill evidence and exit reason.

This allows the service to distinguish:

- exact retry of the same operation;
- reuse of the same mutation ID with changed semantic input.

The latter fails closed with a `TypeError`.

## Repository replay receipt

`PaperTradingRepository.findMutationReceipt(userId, mutationId)` returns an owner-scoped receipt only for an already-applied mutation.

The receipt contains:

- user ID;
- mutation ID;
- paper request ID;
- operation fingerprint;
- resulting aggregate snapshot.

The in-memory reference implementation returns defensive clones and does not expose another user's receipt.

A future durable adapter must store the mutation receipt atomically with the aggregate transition.

## Owner/request binding across asynchronous reads

Each scoped mutation captures a normalized owner/request scope before its first receipt read and reuses that private snapshot for aggregate lookup. Caller mutation while a receipt is loading cannot redirect prepare, cancel, expire, open or close to a different owner/request. The service does not freeze or overwrite caller-owned scope objects.

Every aggregate returned by a scoped lookup, including read-only mark lookup, must match the captured owner and request before planning or returning data. Replay receipts must also match the requested owner, mutation ID, request ID and operation fingerprint; the embedded aggregate must match the owner/request. A malformed adapter result fails with a TypeError before state planning or persistence. Legitimate missing-record reads remain `not_found` and exact retries remain `already_applied`.

Each of the five scoped mutations also captures a private deep copy of its data-only input before the first await. Receipt fingerprinting and later command planning consume that same copy, including nested plan, fill, friction and assumption fields. This prevents a changed caller payload from passing the receipt check for one operation and persisting another. Raw input values are preserved, so the existing operation-fingerprint format and exact-retry semantics remain unchanged. Create already constructs its domain mutation before awaiting the receipt.

Read-only marking captures its price, time and provenance evidence before aggregate lookup. Copying does not freeze or overwrite caller-owned data. Existing domain validation still runs; non-cloneable inputs fail before repository access. This adds no persistence or provider activation.

## Service result behavior

Mutating service calls can return:

- `applied`;
- `already_applied`;
- `conflict`;
- `not_found` for user-scoped request lookup misses.

The service never automatically retries a CAS conflict.

A conflict means the caller must reload/re-evaluate instead of silently overwriting newer state.

## Mark-to-market

`readPaperTradingMark` is read-only.

It:

- loads the owner-scoped aggregate;
- runs the existing pure mark calculation;
- returns the aggregate revision plus calculated mark result;
- performs no persistence mutation.

## Security and isolation

This slice adds no:

- Supabase/database calls;
- PlaceAI resource access;
- market-data HTTP;
- broker credentials;
- provider HTTP;
- live order execution;
- automatic simulated fill generation;
- timers or polling;
- hidden CAS retries.

Issue #16 remains authoritative: no concrete NIVEDGE persistence adapter may target the contaminated/PlaceAI-associated Supabase environment.

## Verification requirements

The dedicated service test covers:

- create + exact retry;
- mutation-ID reuse with changed payload;
- prepare + retry after aggregate advancement;
- user-scoped `not_found`;
- paper open + exact retry;
- read-only mark-to-market;
- close + exact retry;
- conflict propagation;
- proof that a CAS conflict causes exactly one repository mutation attempt.
- scope mutation during receipt lookup across all five scoped mutations;
- incorrect aggregate owner/request rejection before writes or mark calculation;
- incorrect receipt owner/mutation/request/fingerprint and embedded aggregate identity rejection.
- payload changes across both receipt and aggregate waits for all five mutations, including nested open/close evidence and assumptions;
- mark price/source changes during lookup without modifying the caller or introducing writes.

Repository and command tests additionally cover:

- owner-scoped replay receipts;
- defensive receipt clones;
- versioned operation fingerprints;
- fingerprint independence from mutation ID.

The full CI chain must still pass TypeScript, all existing execution/paper safety tests, production build and runtime smoke before this slice can be merged.
