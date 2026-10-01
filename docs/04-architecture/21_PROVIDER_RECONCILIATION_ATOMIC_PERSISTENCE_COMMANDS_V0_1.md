# Provider Reconciliation Atomic Persistence Commands v0.1

Date: 2026-10-01
Gate: 4 — Development Foundation

## Purpose

Nivedge now defines a pure persistence-command contract for reconciliation scheduling, work ownership, lease fencing and completion.

The goal is not to implement a database adapter yet. The goal is to make the future persistence layer unable to weaken already-reviewed domain/concurrency invariants.

Every command declares:

- deterministic command identity;
- exact compare-and-set preconditions;
- an all-or-nothing write set;
- deterministic command receipt;
- receipt-idempotent retry semantics;
- reload-and-recompute conflict semantics.

No database call, Supabase mutation, queue operation, provider HTTP request or broker secret access exists in this layer.

## Command outcomes expected from a future adapter

A persistence adapter implementing this contract must resolve a command into exactly one of these logical outcomes:

### Applied

All command preconditions matched and the complete write set, audits and command receipt committed in one atomic transaction.

Partial success is invalid.

### Already applied

The same deterministic command receipt already exists and matches the same command reference/operation/subject.

The adapter must treat this as an idempotent retry of an already committed command rather than executing the write set again.

### Conflict

One or more compare-and-set preconditions no longer match current persistence state.

The adapter must not partially apply the command.

The caller must reload current durable state and recompute the scheduler/lease/domain decision.

Blind retry of the stale command is forbidden.

## Snapshot references

The command planner derives deterministic SHA-256 snapshot references from canonical JSON.

Canonical JSON rules are intentionally deterministic:

- object keys are sorted;
- undefined object properties are omitted;
- arrays preserve order;
- non-finite numbers and non-JSON values fail closed.

Snapshot references are used instead of copying old credential-bearing state into compare-and-set metadata.

Defined snapshots include:

- execution intent + submission attempt state;
- reconciliation work item state;
- reconciliation lease state;
- exact observed work-set for one reconciliation identity.

## Schedule command

A successful `schedule_work` command binds:

- current execution-state snapshot;
- exact observed reconciliation-identity work-set snapshot;
- absence of the deterministic new work reference;
- absence of the scheduling audit reference.

Its atomic write set includes:

- insert scheduled work;
- append scheduling audit;
- record command receipt.

This closes the multi-scheduler race.

Two isolated scheduler instances can both calculate valid work from the same old empty snapshot. Their commands bind the same old identity work-set snapshot. After one inserts work, the other command must conflict and recompute instead of creating a second in-flight work item.

## Schedule decision audit-only command

Deduplicated or deferred scheduling decisions use `record_schedule_decision`.

They do not mutate work/execution state.

Deduplicated commands also require the referenced duplicate work item to be present in the observed identity work set when the persistence command is created.

The command writes only:

- scheduling decision audit;
- command receipt.

## Initial lease claim command

An initial `claim_work` command binds:

- current execution-state snapshot;
- scheduled work snapshot;
- zero/expected old lease-state snapshot;
- uniqueness of both lifecycle and lease audits.

Its atomic write set includes:

- transition work from `scheduled` to `running`;
- preserve the exact work-start audit emitted by the scheduler layer;
- store generation-1 active lease state;
- append lease-claim audit;
- record command receipt.

The work-start audit and lease-claim audit therefore cannot be split across transactions.

## Claim race fencing

Two workers may independently calculate candidate generation-1 claims from the same old snapshot.

The pure layer intentionally permits that calculation.

Both persistence commands bind the same old work and lease snapshots.

Only one compare-and-set transaction may commit.

The losing worker must reload; it will then see active ownership and follow the busy/stale path.

## Expired/released reclaim command

Reclaim of already-running work does not write another work-start transition.

Its atomic write set includes only:

- next fenced lease state;
- reclaim audit;
- command receipt.

The old work `startedAt` remains unchanged.

## Lease renewal command

`renew_lease` binds the exact current running-work snapshot and exact active lease-state snapshot.

The atomic write set:

- replaces active lease evidence under the same fencing generation;
- appends renewal audit;
- records command receipt.

A stale pre-renewal lease reference cannot satisfy the next compare-and-set.

## Cooperative release command

`release_lease` binds the exact current active lease state.

The atomic write set:

- clears active ownership;
- preserves latest fencing generation;
- records `lastReleasedAt`;
- appends release audit;
- records command receipt.

## Ownership-decision audit-only commands

Busy claims, non-claimable completed work, rejected renewals, rejected releases and rejected completions persist only their lease decision audit plus command receipt.

They bind the old execution/work/lease snapshots so an audit describing stale ownership state is not silently committed after the underlying state has already changed.

## Completion command

`complete_work` is the strongest transaction.

It binds:

- exact old execution intent + submission attempt snapshot;
- exact running work snapshot;
- exact current lease state including active lease reference and fencing generation;
- uniqueness of both work-completion and lease-completion audits.

Its atomic write set includes:

- completed reconciliation work item;
- cleared lease state retaining latest fencing generation/release time;
- resulting execution intent + submission attempt state;
- work-completion audit;
- lease-completion audit;
- command receipt.

The resulting execution state must preserve immutable identity/binding data:

- execution intent ID;
- user ID;
- broker connection ID;
- order-draft version;
- submission attempt ID;
- provider binding.

A stale worker cannot reach this command because lease ownership is rejected before domain completion. Even if a stale command were retained externally, its old work/lease/execution snapshot preconditions must fail.

## Deterministic command receipt

Each command derives a deterministic command reference from:

- operation;
- subject;
- event time;
- semantic preconditions;
- semantic writes.

The receipt is recorded in the same atomic transaction as the write set.

A future adapter must enforce unique command references.

If the receipt already exists for the exact command, the adapter returns `already_applied`.

It must not duplicate audit events or state transitions.

## Audit uniqueness

Every audit append is accompanied by an `audit_reference_absent` precondition.

Audit references are deterministic.

A transaction may never write the same audit twice.

## Persistence adapter requirements

A future implementation must preserve all command semantics using database-native transactional guarantees such as:

- serializable transaction;
- row locks plus exact predicates;
- compare-and-set/version columns;
- uniqueness constraints;
- transactional command receipts.

The specific SQL design remains deferred until the dedicated Nivedge persistence environment exists.

An adapter must never implement these commands as independent best-effort writes.

For example, the following is invalid:

1. update work;
2. separately update lease;
3. separately update execution;
4. separately append audits.

A crash between those operations would violate Nivedge invariants.

They must be one atomic transaction.

## No direct persistence activation

This checkpoint remains an executable specification only.

Issue #16 still blocks Nivedge persistence work because the previously recorded Supabase project is contaminated with PlaceAI artifacts.

Therefore:

- no Nivedge DDL is applied;
- no Supabase RPC/function is created;
- no persistence repository is connected to these commands;
- no queue/worker runtime is enabled;
- no provider HTTP is enabled;
- no broker credentials are read;
- no automatic order retry/resubmission is authorized;
- PlaceAI remains untouched.
