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

The condition-to-episode mechanics are now centralized in
`src/modules/watchlists/background-domain-alert-condition.ts`.
Paper stop/target keeps its existing family-specific identity/evidence references while
reusing the shared account-scope binding, immutable-definition check, chronology,
notification-intent deferral, deduplication, re-arm, audit and generic transport-intent
logic. The original paper-boundary regression remains in CI to prevent behavioral drift.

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

PR #372's price-evaluation persistence command still owns price-specific delivery-intent validation.

This paper-family slice therefore proves source-level episode/audit/transport composition only. It does not claim that paper-boundary delivery intents are hosted or durably persisted yet.

A later reviewed persistence generalization must preserve family-specific validation while accepting the shared transport envelope. Hosted activation remains blocked until the NIVEDGE Development database connector is inspectable.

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
