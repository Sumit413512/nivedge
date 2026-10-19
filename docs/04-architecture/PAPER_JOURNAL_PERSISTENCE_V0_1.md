# Paper Journal Persistence v0.1

Date: 2026-10-05  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Persistence-neutral repository/service contract; no database adapter enabled.

## Purpose

NIVEDGE now has a canonical `PaperTradeContext` that preserves the exact setup snapshot a paper trade followed and an append-only sequence of user notes.

This slice adds the persistence-neutral boundary needed to store that context safely later without coupling journal writes to the main paper request/position aggregate revision.

## Why journal state has its own revision

Paper request/position state and journal notes change for different reasons.

A user adding a note should not compete with a paper-position mark, entry, close, cancellation or expiry transition.

Therefore journal state uses a separate revision counter and separate compare-and-set contract.

The main paper aggregate remains authoritative for request/position lifecycle state.

The journal aggregate remains authoritative only for the setup-bound append-only note history.

## Repository contract

`PaperJournalRepository` exposes:

- owner-scoped `findByRequestId`;
- owner-scoped `listForUser`;
- owner-scoped `findMutationReceipt`;
- atomic `compareAndSet`.

A mutation contains:

- mutation ID;
- user ID;
- paper request ID;
- semantic operation fingerprint;
- expected journal revision;
- next canonical `PaperTradeContext`.

## Creation rule

A new journal aggregate must start from a validated `PaperFollowRequest` that already contains the canonical `PaperSetupSnapshot`.

The initial journal is empty.

Legacy paper requests without a setup snapshot fail closed.

## Append rule

Every journal transition must append exactly one entry.

Existing entries cannot be changed, removed, reordered or replaced.

The canonical domain layer still enforces:

- request/version binding;
- unique journal entry IDs;
- allowed note kinds;
- note length limits;
- chronological append order;
- no journal entry before setup capture.

## Optimistic concurrency

The repository uses compare-and-set revisions.

Example:

- client A reads journal revision 3;
- client B reads journal revision 3;
- client A appends a note and commits revision 4;
- client B tries to append using expected revision 3;
- client B receives `conflict` and must reload/re-evaluate.

NIVEDGE never silently overwrites the newer journal state.

## Idempotent retry

Each operation carries a deterministic semantic fingerprint.

Applied mutations produce an owner-scoped replay receipt containing:

- mutation ID;
- request ID;
- operation fingerprint;
- resulting journal aggregate.

The retry-safe journal service checks the receipt before re-planning against newer state.

An exact retry returns `already_applied`.

Reusing the same mutation ID with different semantic input fails closed.

## Owner isolation

Reads, receipts and list operations are scoped by user ID.

A request owned by another user is not revealed through a successful read.

The in-memory reference implementation returns defensive clones so callers cannot mutate stored state through object references.

## Application service

The service supports:

- create journal context from a canonical paper request;
- append one journal entry;
- read journal context.

It does not invent IDs, timestamps or note text.

It does not retry CAS conflicts automatically.

### Stable input and owner binding

Append captures a private deep copy of the data-only mutation input before the first repository await. Receipt fingerprinting and later append planning consume the same note ID, kind, text, timestamp and mutation ID. Caller changes during either receipt or aggregate lookup cannot rewrite the pending operation. Caller-owned input remains untouched; existing fingerprint format, chronological rules and exact retries remain unchanged. Create already constructs its domain mutation before awaiting a receipt.

Append and read validate that returned journal context belongs to the captured user and paper request. Retry receipts must match owner, mutation ID, request ID and operation fingerprint; their embedded journal must also match owner/request. Invalid adapter observations fail before returning data or attempting a write. Legitimate missing/foreign lookups remain `not_found` when the repository returns no record.

## Side-effect boundary

This slice adds no:

- Supabase/database call;
- SQL migration;
- provider HTTP;
- market-data read;
- broker credential;
- broker order;
- live trading;
- timer/polling loop;
- PlaceAI resource.

The in-memory repository exists only as an executable reference for repository semantics and tests.

## Database blocker

Issue #16 remains authoritative.

Do not implement a concrete NIVEDGE journal adapter against the PlaceAI-associated Supabase project.

A future dedicated NIVEDGE-only database adapter must preserve the repository contract atomically and enforce equivalent owner isolation/RLS.

## Verification

Dedicated tests cover:

- create-only journal initialization;
- append exactly one entry;
- immutable historical entries;
- stale revision conflicts;
- exact mutation replay;
- changed-payload mutation-ID reuse rejection;
- owner-scoped reads and receipts;
- defensive clones;
- chronological list ordering;
- retry-safe service create/append behavior;
- `not_found` masking for foreign/unknown requests;
- one-attempt CAS conflict propagation;
- note payload mutation across receipt and aggregate waits without changing the planned operation;
- wrong-owner/request journal contexts rejected before reads return or writes occur;
- invalid receipt metadata and embedded journal identity rejected;
- absence of database/provider/broker side effects.

The full NIVEDGE CI, TypeScript, production build, runtime smoke and Cloudflare preview/health gates must pass before merge. Apply browser regression checks when mounted UI behavior changes; this service-only boundary does not mount a journal mutation route or enable persistence.
