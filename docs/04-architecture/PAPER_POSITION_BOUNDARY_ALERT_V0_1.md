# NIVEDGE Paper Position Boundary Alert Contract v0.1

Date: 2026-12-05  
Scope: internal development contract only

## Purpose

This contract adds the first non-price-definition Stage 8 alert family by deriving stop-loss and target alert episodes from the already-verified paper-trading domain.

It does not create a second paper-position or notification state machine. It reuses:

- `validatePaperPositionSnapshot`;
- `markPaperPosition`;
- the existing account-scoped `BackgroundAlertEvaluationState`;
- the existing background-alert audit envelope;
- the generic background-alert transport intent introduced by PR #378;
- the existing transport lifecycle after a delivery intent is ready.

## Authoritative trigger source

The alert contract never compares raw prices independently.

It calls `markPaperPosition(position, markEvidence)`, so long/short stop-loss and target semantics remain owned by the paper-trading domain.

Only an open, valid paper-position snapshot can participate.

The alert contract does not close the position, create simulated fill evidence, mutate a paper request, or call a broker.

## Mark freshness

The alert policy defines a bounded maximum mark age.

A mark:

- from the future is unavailable;
- older than the policy limit is unavailable;
- fresh and inside the plan is waiting;
- fresh and at/beyond the paper-domain stop or target is triggered.

Unavailable marks preserve an existing trigger episode so temporary data gaps do not manufacture a second episode.

## Shared transition primitive

The condition-to-episode mechanics are centralized in
`src/modules/watchlists/background-domain-alert-condition.ts`.
Paper stop/target keeps its family-specific identity/evidence namespaces while reusing
shared account-scope binding, immutable-definition checks, chronology,
notification-intent deferral, deduplication, re-arm, audit and generic transport-intent
logic. The original paper-boundary regression remains in CI, and the separate non-price
persistence validator continues to revalidate the paper family namespace/evidence contract.

## Shared episode state

Stop-loss and target each use a namespaced alert identifier inside the existing background-alert evaluation state.

The evaluator:

- creates an episode on the first authoritative boundary trigger;
- retains the first trigger timestamp;
- retains a deterministic metadata-only trigger-evidence reference;
- deduplicates sustained boundary conditions after delivery is planned;
- re-arms when the position mark returns inside the plan;
- can therefore create a new episode after a genuine later re-crossing.

Unrelated price-alert or other-family episodes in the same account state are preserved.

A missing target is treated as an unavailable definition rather than fabricated.

## Notification intent

The existing account notification intent remains metadata, not authorization.

When intent is off:

- the trigger episode is retained;
- the first trigger evidence is retained;
- no transport intent is emitted.

If intent later becomes enabled while the same boundary remains triggered:

- the original episode is reused;
- the original first-trigger timestamp is reused;
- the original trigger-evidence reference is reused;
- exactly one generic transport intent becomes ready.

This prevents a preference change from manufacturing a second trigger episode.

## Transport reuse

A ready paper-boundary delivery is emitted as the common `BackgroundAlertTransportIntent`.

It can then enter the already-verified channel-permit, attempt, retry, acknowledgement and transport-persistence stack.

The paper alert contract itself performs no notification send.

## Current persistence boundary

PR #372's price-evaluation persistence command still owns price-specific delivery-intent validation and remains unchanged.

The separate [Non-Price Alert Evaluation Persistence Command v0.1](./BACKGROUND_ALERT_NON_PRICE_PERSISTENCE_COMMAND_V0_1.md) now defines source-level atomic persistence for the `paper_position_boundary` family. It reuses the exact shared evaluation-state compare-and-set fingerprint, revalidates paper namespaces/evidence/audit semantics, and rejects any mutation of unrelated price or other-family episodes.

This is still a persistence **contract**, not hosted persistence. No Supabase/database adapter is activated, and hosted promotion remains blocked until the NIVEDGE Development database connector is inspectable.

## Explicit non-goals

This contract performs no:

- database write;
- Supabase call;
- scheduler or timer;
- market-data polling;
- queue publication;
- email, SMS or web-push send;
- service-worker operation;
- paper-position close;
- simulated paper exit;
- broker API call;
- order execution.

## Verification

`scripts/test-paper-position-boundary-alert.mjs` verifies:

- authoritative long-position target and stop-loss triggers;
- waiting behavior;
- account notification-intent deferral and later enablement;
- retention of the first trigger evidence;
- sustained-trigger deduplication;
- re-arm and later new episode;
- stale/future mark rejection;
- unrelated background-alert episode preservation;
- generic transport-lifecycle reuse;
- closed-position rejection;
- secret/destination-free output;
- source guards against database/network/scheduler/notification/broker side effects and automatic paper closing.
