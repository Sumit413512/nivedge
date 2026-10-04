# Paper Setup Snapshot & Journal Context v0.1

Date: 2026-10-04  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Persistence-neutral domain contract; no durable database storage enabled.

## Purpose

Stage 4 requires a paper trade to retain:

- the original setup it was based on;
- the exact immutable opportunity version;
- user journal notes linked to that paper trade.

The trader UI already keeps a page-session note and setup/version details, but those values were presentation-only.

This slice introduces the domain contract that a future dedicated NIVEDGE persistence layer must store.

## Setup snapshot

`PaperSetupSnapshot` captures:

- paper follow request ID;
- user ID;
- opportunity ID;
- exact opportunity version ID;
- opportunity version number;
- expert profile ID;
- canonical instrument;
- long/short direction;
- source opportunity execution mode;
- source publication status;
- published timestamp when available;
- validity cutoff when available;
- snapshot capture timestamp;
- optional source label.

## Binding rules

A setup snapshot is accepted only when:

- the source opportunity is `published`;
- opportunity version ID matches the paper request;
- canonical instrument matches the paper request exactly;
- long/short direction matches the request order side;
- snapshot capture time is not after request creation;
- snapshot/request do not predate publication when publication time exists;
- snapshot/request occur before `validUntil` when a validity cutoff exists;
- opportunity version number is a positive safe integer;
- source execution mode is an allowed execution mode.

Neutral opportunities cannot be silently converted into a buy/sell paper snapshot.

## Journal contract

Journal entries are linked to:

- exact paper follow request ID;
- exact opportunity version ID.

Supported v0.1 entry kinds:

- `plan_note`;
- `management_note`;
- `review_note`.

Each entry requires:

- unique non-empty journal ID;
- non-empty user note;
- explicit timezone-aware timestamp;
- note length no greater than 4000 characters.

Entries are append-only and must remain in chronological order.

A journal entry cannot predate the setup snapshot.

## Persistence revalidation

`validatePaperTradeContextForRequest` treats stored context as untrusted.

It revalidates:

- setup/request binding;
- published source status;
- version/instrument/direction binding;
- source timing;
- every journal entry ID;
- every journal request/version binding;
- every journal kind;
- note limits;
- chronology;
- duplicate IDs.

This is required because a future database row must not become trusted merely because TypeScript typed it.

## Why this is a companion contract

This slice deliberately does not add the context to the current CAS repository aggregate yet.

Reason:

- issue #16 still blocks durable NIVEDGE persistence;
- changing the aggregate storage shape before a verified database/RLS design would create premature migration assumptions;
- the current paper request/position CAS contract is already stable and verified;
- this companion contract can be mapped atomically beside the aggregate once the dedicated persistence design is approved.

## UI relationship

The current `/trader` page already captures:

- opportunity version number;
- symbol/market;
- direction;
- source label;
- user journal note.

Those page-session values remain session-local and are not falsely presented as durable journal records.

A later persistence integration must convert the approved published opportunity + paper request into this domain context before durable storage.

## Safety boundary

This module performs no:

- database/Supabase access;
- repository write;
- compare-and-set;
- provider read;
- market-data HTTP;
- broker call;
- live execution;
- timer/polling;
- generated timestamp;
- random ID generation.

All IDs and timestamps are explicit inputs.

## Verification

Automated coverage verifies:

- exact published opportunity binding;
- opportunity version binding;
- instrument binding;
- direction binding;
- publication/validity timing;
- normalized source label;
- persisted snapshot revalidation;
- append-only journal creation;
- journal note normalization;
- chronological append order;
- duplicate journal ID rejection;
- journal note length limit;
- journal request/version binding;
- tampered persisted context rejection;
- purity/source guards.

## Remaining persistence work

Durable setup snapshots and journal entries remain blocked by issue #16 until a dedicated NIVEDGE-only database is verified.

When that environment exists, the persistence design must ensure:

- owner-scoped RLS;
- immutable setup snapshot fields;
- append-only or explicitly versioned journal semantics;
- atomic relationship with the paper request;
- no PlaceAI database/resource reuse.
