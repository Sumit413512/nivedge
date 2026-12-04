# NIVEDGE Background Alert Persistence Command Contract v0.1

Date: 2026-12-05  
Scope: internal development contract only

## Purpose

This contract defines the persistence boundary immediately after the deterministic background alert evaluator. It turns one already-computed evaluation cycle into a single atomic, receipt-idempotent persistence command.

It does **not** execute a database write. It defines what a future database adapter must persist and the compare-and-set / uniqueness preconditions that adapter must enforce.

## Persisted logical records

Each command contains:

- the replacement account-scoped trigger-episode evaluation state;
- any newly planned delivery intents;
- metadata-only evaluation audit envelopes;
- one deterministic command receipt.

The command itself is deterministic for the same previous state, cycle identity, timestamp and evaluator result.

## Concurrency and retry semantics

Every command declares:

- `atomicity: all_or_nothing`;
- `retrySemantics: receipt_idempotent`;
- `conflictSemantics: reload_and_recompute`.

Required preconditions include:

1. the command receipt does not already exist;
2. the persisted account evaluation state matches the exact previous-state snapshot reference;
3. every new delivery-intent reference is absent;
4. every new audit reference is absent.

A storage adapter must evaluate all preconditions and apply all writes in one transaction. A failed state snapshot comparison is a concurrency conflict, not permission to overwrite another cycle.

## Delivery-intent binding

A delivery intent is accepted only when it binds:

- the same account scope;
- a planned trigger episode present in the next evaluation state;
- the exact episode reference;
- the exact delivery-intent reference;
- a supported instrument/direction and bounded positive price fields;
- valid timestamped observation/evaluation metadata;
- a bounded opaque source reference.

This prevents an arbitrary delivery intent from being persisted beside unrelated state.

## Audit safety

Audit records must:

- use the background-alert audit version;
- bind the exact account and cycle;
- retain `transportExecuted: false`;
- retain `orderExecutionAllowed: false`;
- use bounded opaque references.

The command carries no Authorization header, cookie, API key, broker credential or raw provider response contract.

## Explicit non-goals

This contract performs no:

- Supabase/database connection;
- SQL execution or migration;
- timer/cron scheduling;
- provider polling or streaming;
- queue publication;
- browser/service-worker notification;
- email, SMS or push-vendor delivery;
- broker call;
- order placement.

The hosted NIVEDGE Development connector remains independently blocked by PostgreSQL `28P01`. This source contract must not be represented as hosted persistence evidence.

## Future adapter requirements

A future reviewed adapter may implement this command only after the hosted persistence environment is inspectable. It must:

- execute all preconditions and writes transactionally;
- enforce account ownership/RLS at the database boundary;
- keep command receipts, delivery-intent references and audit references unique;
- reject stale state snapshots rather than last-write-wins overwrites;
- return a bounded receipt/outcome without leaking secrets;
- never interpret a persisted delivery intent as transport success.

Transport acknowledgement, retry and delivery-result state require a separate reviewed contract.

## Verification

`scripts/test-background-alert-persistence-command.mjs` verifies:

- deterministic command and receipt references;
- receipt-idempotent retry semantics;
- exact previous-state compare-and-set precondition;
- account/cycle binding;
- delivery-intent to planned-episode binding;
- delivery-intent and audit uniqueness;
- waiting cycles with no delivery intent;
- transport/execution safety invariants;
- bounded opaque source references;
- secret-free and side-effect-free source boundaries.
