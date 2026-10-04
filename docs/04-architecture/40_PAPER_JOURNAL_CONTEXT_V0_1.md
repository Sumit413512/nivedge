# Paper Journal Context v0.1

Date: 2026-10-04  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Pure domain foundation; durable persistence still blocked by issue #16.

## Purpose

A paper trade should preserve two different kinds of history:

1. the immutable trade setup the user followed;
2. the user's own notes as the trade is planned, managed and reviewed.

These are different responsibilities and are modeled separately.

The setup snapshot is immutable.

The journal is append-only.

## Canonical setup source

This slice deliberately reuses the canonical `PaperSetupSnapshot` introduced by the paper setup snapshot foundation.

It does not define another setup snapshot shape.

`PaperTradeContext` is derived from a validated `PaperFollowRequest` that already contains the canonical setup snapshot.

This prevents two competing setup-history models from drifting apart.

## Context contract

`PaperTradeContext` contains:

- user ID;
- paper follow request ID;
- opportunity version ID;
- canonical setup snapshot;
- ordered journal entries.

A context cannot be created for a legacy paper request that has no setup snapshot.

That fail-closed rule ensures journal history always has a known setup baseline.

## Journal entry contract

A `PaperJournalEntry` contains:

- unique entry ID;
- paper follow request ID;
- opportunity version ID;
- kind;
- note;
- created timestamp.

Supported kinds:

- `plan_note`;
- `management_note`;
- `review_note`.

Journal note text must be non-empty and cannot exceed 4,000 characters.

## Binding rules

Each journal entry must remain bound to:

- the same paper follow request;
- the same opportunity version;
- the setup capture timestamp.

An entry cannot predate the setup snapshot.

The entire context can be revalidated against the authoritative paper request.

That validation checks:

- user identity;
- request identity;
- opportunity version;
- exact canonical setup snapshot equality.

## Append-only ordering

Journal entry IDs must be unique within the paper trade context.

Entries must be appended in chronological order.

An earlier entry cannot be inserted after a later entry.

This provides deterministic journal history without requiring hidden sorting or mutable edits.

## Why journal is not embedded in PaperFollowRequest

The setup snapshot is immutable request identity.

The journal is user-generated history that can grow over time.

Putting journal entries directly inside `PaperFollowRequest` would make a mutable note stream part of the request's immutable identity and CAS transition contract.

Keeping them separate allows:

- setup identity to stay immutable;
- notes to grow independently;
- future persistence to use a journal-specific append model;
- lifecycle transitions to stay focused on request/position state.

## Persistence boundary

This slice does not add:

- a database table;
- Supabase calls;
- migrations;
- repository writes;
- API routes;
- background jobs.

A future dedicated NIVEDGE persistence adapter can store journal entries in an owner-scoped append-only table keyed by paper follow request.

Issue #16 remains authoritative: do not use the PlaceAI-associated Supabase project for NIVEDGE paper history.

## Session UI relationship

The existing trader session draft already contains a temporary user note.

That session-only note is not automatically promoted into durable journal history because no durable paper request exists yet in the live product.

When durable paper request creation is enabled, the session plan note can be converted into an initial `plan_note` entry after the request and canonical setup snapshot are created successfully.

## Verification

Regression coverage checks:

- context derives from a request with canonical setup snapshot;
- context/request user and version binding;
- runtime-frozen context/journal entries;
- unique journal entry IDs;
- append-only chronological order;
- note length limit;
- no entry before setup capture;
- canonical setup equality against request;
- legacy no-snapshot requests fail closed;
- no time generation, randomness, network, database, repository or broker side effects.

The full CI chain must also pass existing execution, paper-trading, project isolation, TypeScript, production build and runtime smoke checks before merge.
