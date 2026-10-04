# Paper Setup Snapshot v0.1

Date: 2026-10-04
Gate: 4 — Development Foundation
Roadmap stage: 4 — Paper trading engine
Status: Backward-compatible snapshot foundation; durable persistence still blocked by issue #16.

## Purpose

A paper trade must preserve what the trader actually followed.

If an expert profile, source label, evidence coverage or published setup changes later, historical paper records must not silently inherit the new values.

This slice adds a versioned immutable setup snapshot that can travel with a paper-follow request.

## Snapshot contract

`paper-setup-snapshot-v1` captures:

- opportunity ID;
- immutable opportunity version ID;
- opportunity version number;
- exact canonical instrument;
- long/short direction;
- original setup execution mode;
- published timestamp when available;
- valid-until timestamp when available;
- expert/source identity shown to the trader;
- registration/publication status shown at capture time;
- optional evidence coverage summary shown at capture time;
- exact `capturedAt` timestamp.

The snapshot does not contain:

- live market prices;
- simulated fill prices;
- broker order state;
- future performance;
- user-entered stop/target levels.

Those remain separate domain facts.

## Chronology

Snapshot creation fails closed when:

- `capturedAt` is before `publishedAt`;
- `capturedAt` is at/after `validUntil`;
- evidence calculation time is after `capturedAt`;
- publication/validity chronology is impossible.

A setup with a validity end cannot create a paper request whose `expiresAt` extends beyond that end.

## Paper request binding

`PaperFollowRequest` now supports an optional `setupSnapshot`.

Optionality is intentional for backward compatibility with existing in-memory/test records while the project still lacks an approved durable NIVEDGE database.

When a snapshot is supplied it must match:

- `opportunityVersionId`;
- canonical instrument;
- order side (`buy -> long`, `sell -> short`);
- request creation timestamp.

The snapshot is normalized and validated at the paper-request boundary.

## Trader capture

The `/trader` session paper-plan flow now creates the canonical setup snapshot from the selected trader projection at the same timestamp used for the plan.

If the selected setup is expired or internally inconsistent, the UI fails closed with a trader-readable message rather than saving a misleading paper plan.

No provider read or broker action is triggered by snapshot capture.

## Transition immutability

Paper aggregate transition validation now compares `setupSnapshot` across every mutation.

A prepare/open/close/cancel/expire transition cannot change the captured setup history.

## Entry friction history fix

During this work an existing historical-integrity gap was found:

the aggregate's open-position identity comparison preserved core entry-fill fields but did not compare nested `executionFriction`.

That could allow a later close candidate to carry a different, internally valid friction record while keeping the same entry price/timestamps.

The transition guard now compares the complete entry friction identity:

- policy;
- phase/side;
- observed/simulated prices;
- configured/effective slippage;
- optional limit;
- turnover;
- slippage cost;
- fixed/turnover charges;
- total simulated charges;
- total execution friction;
- assumptions.

Therefore close transitions cannot rewrite original entry-cost history.

## Persistence boundary

No schema migration is included.

A future dedicated NIVEDGE persistence adapter should store the snapshot atomically with the paper request aggregate.

Issue #16 remains authoritative: do not map this contract onto the contaminated PlaceAI-associated Supabase project.

## Verification

Regression coverage checks:

- runtime-frozen normalized snapshots;
- publication/capture/validity chronology;
- evidence coverage arithmetic;
- request version/instrument/direction/time binding;
- request expiry cannot exceed setup validity;
- snapshot preservation across lifecycle transitions;
- snapshot mutation is rejected;
- valid-but-different entry friction is rejected during close;
- trader source captures a setup snapshot at paper-plan time;
- full CI, TypeScript, build and browser regression remain required before merge.