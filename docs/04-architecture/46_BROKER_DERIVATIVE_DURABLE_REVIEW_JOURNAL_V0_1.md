# Broker derivative durable review journal v0.1

## Purpose

This checkpoint follows the explicit simulated NFO/BFO position lifecycle. It gives a user a deliberate way to preserve a closed simulated derivative result across browser restarts without pretending that the result is a Zerodha position, a broker fill, a published Research opportunity, or durable NIVEDGE account history.

## Storage boundary

- Session simulated positions remain in the existing sessionStorage namespace.
- A closed result is copied into the review journal only after an explicit user action.
- The review journal uses a separate localStorage namespace and stores at most 100 validated closed results.
- Every archived result is re-decoded through the derivative position validator. Entry/exit provider identity, tick alignment, immutable draft metadata and closed-result arithmetic must still validate.
- Tampered or malformed records fail closed on read.
- Review notes are append-only per archived result, bounded to 40 notes and 2000 UTF-8 bytes per note.
- Archive and note identities are idempotent; an identity reused with conflicting content fails closed.

## Provenance boundary

Broker derivatives are identified by their verified provider contract identity. They are never promoted into opportunityVersionId, expert provenance, publication, marketplace, Research evidence, or the existing opportunity-backed Paper Trades account record.

## Execution boundary

This journal performs no broker HTTP request, WebSocket connection, order submission, modification, cancellation, GTT action, margin reservation, automatic stop/target execution or market-data persistence.

The journal stores only an already closed simulated position snapshot and user-authored review notes. Live broker execution remains disabled.

## Durability boundary

v0.1 is durable only inside the current browser profile/device. It is intentionally not account-synced and is not described as server or broker history. A future account-synced broker-derivative journal must use its own owner-scoped persistence model rather than reusing the published-opportunity paper schema.

## Verification

The executable journal test covers:

- rejection of open positions;
- explicit closed-result archive;
- durable localStorage round-trip;
- archive idempotency;
- append-only review-note idempotency and conflict rejection;
- reuse of the derivative closed-position validator;
- rejection of tampered closed-result arithmetic.

CI and package verify run the new test alongside derivative draft, live-mark and session-position tests.
