# NIVEDGE Background Alert Transport Persistence Command Contract v0.1

Date: 2026-12-05  
Scope: internal development contract only

## Purpose

This contract defines the atomic persistence boundary for the transport lifecycle introduced after a background alert delivery intent has been evaluated and persisted.

It converts exactly one validated lifecycle transition into a deterministic, receipt-idempotent persistence command. It does **not** execute a database write and it does **not** send a notification.

Two transition families are supported:

1. planning a transport attempt;
2. applying a normalized transport observation.

## Core storage invariants

Every command declares:

- `atomicity: all_or_nothing`;
- `retrySemantics: receipt_idempotent`;
- `conflictSemantics: reload_and_recompute`;
- `databaseExecutedByContract: false`;
- `transportExecutedByContract: false`;
- `userDeliveryConfirmed: false`;
- `orderExecutionAllowed: false`.

A future adapter must enforce all preconditions and writes in one transaction.

## State compare-and-set

The command hashes the complete validated previous transport state into an exact snapshot reference.

The first transport attempt has no earlier transport-state row by design. Its command therefore requires the account/delivery-intent transport state to be absent. This makes concurrent first-attempt planning single-winner without inventing a separate initialization write.

Every later transition requires the currently persisted state for the same account/delivery intent to match the exact previous-state snapshot. A mismatch is a concurrency conflict; it is not permission to overwrite another worker's progress.

The command also requires the referenced delivery intent to already exist. Attempt-existence preconditions are scoped to that same account and delivery intent.

## Attempt planning persistence

A valid attempt-planning transition requires:

- previous state `ready` or `retry_wait`;
- next state `attempt_planned`;
- attempt count incremented by exactly one;
- the plan to bind the exact account, delivery intent, episode, channel, permit, policy snapshot, attempt number and planning timestamp;
- the planning audit to bind the exact plan and carry `transport_attempt_planned`;
- a retry to preserve the previous channel and exact retry-policy snapshot.

Preconditions include:

- command receipt absent;
- delivery intent exists;
- transport state is absent for the first attempt, or the exact retry-state snapshot matches for a later attempt;
- account/delivery-intent-scoped attempt reference absent;
- audit reference absent.

Writes include:

- replacement transport state;
- immutable transport-attempt plan;
- transport audit;
- command receipt.

Persisting the attempt before any future external send is required so an executor can recover identity without inventing a second attempt.

## Observation persistence

An observation transition requires:

- previous state `attempt_planned`;
- the persisted attempt to already exist;
- observation binds the exact attempt;
- observation timestamp is not earlier than attempt planning;
- next state preserves attempt count, channel and policy snapshot;
- audit event, timestamp, outcome reference and decision reason match the normalized lifecycle result.

Outcome semantics are fail closed:

- provider acknowledgement must retain the exact provider acknowledgement reference and the audit reason `provider_acknowledged_transport_not_end_user_delivery`;
- retryable failure may transition to `retry_wait` with its exact failure code;
- exhausted retry must use `retry_attempt_limit_exhausted`;
- terminal failure state and audit must retain the exact normalized failure code;
- transport ambiguity must use `transport_outcome_ambiguous_no_automatic_retry` and `ambiguous_transport_must_not_auto_retry`.

Preconditions include:

- command receipt absent;
- delivery intent exists;
- exact previous attempt-planned state snapshot matches;
- account/delivery-intent-scoped attempt reference exists;
- outcome reference absent;
- audit reference absent.

Writes include:

- replacement transport state;
- immutable transport-outcome receipt;
- transport audit;
- command receipt.

## Idempotency and uniqueness

Equivalent command inputs produce the same command reference.

A future database adapter must keep unique:

- command references;
- attempt references;
- outcome references;
- audit references.

A repeated command receipt means the same transition was already persisted. It must not be treated as permission to send or retry externally.

## Privacy and security boundary

The contract contains only bounded metadata and opaque references.

It does not carry:

- Authorization headers;
- cookies;
- access tokens;
- API keys;
- email addresses;
- phone numbers;
- push endpoints;
- notification message bodies;
- provider credential material;
- broker credentials.

The persistence command never converts provider acknowledgement into end-user delivery evidence.

## Explicit non-goals

This contract performs no:

- Supabase/database connection;
- SQL execution;
- migration;
- queue publication;
- timer/cron scheduling;
- web-push send;
- email send;
- SMS send;
- provider HTTP call;
- service-worker operation;
- broker API call;
- order placement.

The hosted NIVEDGE Development database connector remains blocked by PostgreSQL `28P01`. This source contract is not hosted persistence evidence.

## Future adapter requirements

A future reviewed persistence adapter may implement these commands only after the hosted NIVEDGE Development database is inspectable. It must:

1. enforce all preconditions and writes transactionally;
2. enforce account ownership/RLS at the database boundary;
3. preserve delivery-intent, attempt, outcome and audit uniqueness;
4. reject stale snapshots instead of last-write-wins overwrites;
5. return a bounded receipt without leaking secrets;
6. keep persistence success separate from notification-send success;
7. keep notification transport completely separate from broker/order execution.

## Verification

`scripts/test-background-alert-transport-persistence-command.mjs` verifies:

- deterministic receipt-idempotent attempt-planning commands;
- first-attempt state-absence concurrency control;
- exact previous-state CAS snapshots for retry/observation transitions;
- delivery-intent existence precondition;
- attempt absent/existing preconditions by transition type;
- deterministic observation/outcome persistence;
- provider acknowledgement without end-user delivery claims;
- retryable failure and retry-state persistence;
- retry exhaustion;
- terminal and ambiguous outcomes;
- retry channel and policy-snapshot continuity;
- runtime channel/audit-event allowlists;
- exact audit decision-reason semantics;
- command/evidence chronology;
- secret/destination-free serialization;
- source guards against database, transport, scheduler, notification and broker side effects.
