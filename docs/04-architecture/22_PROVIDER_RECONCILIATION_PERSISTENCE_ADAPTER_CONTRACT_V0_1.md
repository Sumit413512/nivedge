# Provider Reconciliation Persistence Adapter Contract v0.1

Date: 2026-10-02
Gate: 4 — Development Foundation

## Purpose

Nivedge now defines the execution-result contract between reviewed reconciliation persistence commands and a future concrete persistence adapter.

This checkpoint does not connect to Supabase, PostgreSQL, an RPC, a queue or any broker provider.

The adapter boundary exists to prevent a future repository implementation from weakening the atomic persistence-command semantics already defined by the domain layer.

## Adapter input

A concrete adapter receives exactly one validated:

`ProviderReconciliationPersistenceCommand`

The command must retain:

- version `nivedge-reconciliation-persistence-command-v1`;
- deterministic command reference that is recomputed from the canonical semantic preconditions/writes;
- supported operation;
- timezone-aware occurrence time;
- `atomicity: all_or_nothing`;
- `retrySemantics: receipt_idempotent`;
- `conflictSemantics: reload_and_recompute`;
- exactly one matching command-receipt absence precondition, in the first precondition position;
- exactly one matching command-receipt write, in the final write position;
- only supported persistence precondition/write kinds;
- `authoritativeExecutionEvidence: false`;
- `automaticResubmissionAllowed: false`.

Malformed commands fail before a concrete adapter is invoked.

The command boundary also recomputes the canonical command reference from the semantic preconditions and writes. A caller cannot alter a reviewed work item, lease state, execution state, audit payload, subject, or write set while retaining the old command identity. The deterministic receipt write must be the final write and must exactly bind the canonical command.

## Required adapter outcomes

A concrete adapter may return only four logical observations.

### applied

The complete command transaction committed successfully.

The adapter must return:

- the exact deterministic command receipt produced by the command;
- a non-empty transaction reference;
- `commitScope: all_command_writes_and_receipt`;
- an evaluated-precondition count exactly equal to the command precondition count;
- a committed-write count exactly equal to the full command write count, including the receipt write.

The boundary validates the receipt version, command reference, operation, subject reference and occurrence time.

A mismatched receipt, partial write count, partial scope or missing transaction reference is not success. It becomes an invalid adapter result with unknown command effect.

### already_applied

The deterministic command receipt already exists and exactly matches the command.

This is idempotent success.

The command effect is known to be applied, but not by the current invocation.

The adapter must return `writesReplayed: false` and must not repeat the write set.

Any already-applied observation that reports or implies write replay is invalid.

### conflict_reload_required

The transaction was not applied by this attempt because one or more ordinary command preconditions no longer match durable state.

The adapter must explicitly attest `receiptState: absent`. If the deterministic receipt is present and matches, the result is `already_applied`, not conflict.

The adapter must return one or more deterministic failed-precondition references and explicitly confirm `receiptState: absent`.

Every failed reference must:

- belong to the current command;
- be unique;
- correspond to an actual command precondition;
- not be the command-receipt absence precondition.

A matching command receipt is resolved as `already_applied`, never as a generic conflict. The receipt-absence precondition therefore cannot appear inside a normalized conflict failure set.

Conflict result semantics are:

- command effect: not applied by this attempt;
- reload required: yes;
- automatic retry allowed: no.

The caller must reload durable state and recompute the scheduler/lease/domain decision.

### adapter_error

The persistence adapter could not provide trustworthy atomic success/conflict evidence.

Supported adapter error codes are:

- `adapter_unavailable`;
- `transaction_failed`;
- `outcome_unknown`;
- `receipt_mismatch`.

Adapter errors never imply state transition success.

The normalized result always requires durable reload before any retry.

## Adapter exceptions

A thrown adapter exception is normalized to:

`adapter_error / adapter_exception`.

It intentionally uses:

`commandEffect: unknown`.

This is important because a remote database transaction may commit immediately before a connection or process failure prevents the result from reaching the caller.

Therefore a thrown exception must never be interpreted as "definitely not applied" or "safe to retry."

The caller must reload:

- deterministic command receipt;
- durable execution/work/lease state as relevant.

Only then may it decide whether to continue.

Exception messages are not copied into normalized results, preventing accidental secret or connection-string leakage.

## Malformed adapter results

The execution wrapper treats malformed responses as:

`adapter_error / invalid_adapter_result`.

Examples include:

- forged receipt;
- mismatched subject/operation;
- unknown conflict precondition reference;
- duplicate failed-precondition references;
- empty conflict failure set;
- a generic conflict for command-receipt existence;
- unsupported disposition such as `partial_commit`.

A malformed success can never advance caller state.

## Canonical command-integrity verification

Before a concrete adapter is invoked, Nivedge revalidates the persistence command itself.

The validator reconstructs the deterministic command reference from the canonical semantic preconditions and semantic writes, excluding only the generated receipt-absence precondition and generated receipt write.

It also requires:

- the supported command namespace/version;
- supported operation;
- strict atomic/idempotent/reload-only safety flags;
- supported precondition/write kinds;
- receipt-absence precondition first;
- receipt write last;
- exact receipt binding to command reference, operation, subject and occurrence time.

If any semantic write/precondition is changed while retaining the old command reference, validation fails before `executeAtomically(...)` is called.

This prevents the adapter boundary from accepting a command whose deterministic identity no longer represents its actual transaction semantics.

## Partial commit semantics are forbidden

The adapter contract has no `partial` or `partially_applied` success type.

A concrete implementation must execute the persistence command as one atomic transaction.

If a future adapter returns any partial-commit representation, mismatched committed-write count or incomplete atomic scope, the wrapper rejects it as an invalid adapter result.

The persistence layer must never expose a state such as:

- work updated but lease not updated;
- lease updated but execution state not updated;
- state updated but audit absent;
- audit written but command receipt absent.

The command transaction is all-or-nothing.

## Deterministic failed-precondition references

Every command precondition receives a deterministic reference:

`nivedge-reconciliation-persistence-precondition-v1:<commandReference>:<index>:<kind>`

These references are safe operational identifiers.

They allow a concrete database adapter to report exactly which compare-and-set predicate failed without copying sensitive old-state payloads into the execution result.

## Concrete adapter interface

A future implementation conforms to:

`executeAtomically(command)`

The adapter is treated as an external trust boundary: its raw return value is runtime-validated rather than trusted only through TypeScript types.

It returns a persistence adapter observation only after the wrapper validates the raw shape and evidence.

The reviewed wrapper:

`executeProviderReconciliationPersistenceCommand(...)`

then validates and normalizes the result.

The concrete adapter must not:

- mutate the command;
- split command writes across independent transactions;
- infer success from affected-row heuristics without receipt/state validation;
- hide CAS conflict as success;
- retry automatically after unknown transaction outcome.

## Retry rules

### applied

No retry.

### already_applied

No retry; treat the command as successful idempotent completion.

### conflict_reload_required

Reload durable state and recompute a new command.

Do not replay the stale command automatically.

### adapter_error

Reload deterministic command receipt and durable state first.

The normalized recovery action is `reload_receipt_and_state_before_retry`.

Do not assume whether the command committed.

Do not blindly retry or recompute from cached state.

## Security boundary

The adapter result contract contains no broker credentials, provider response body, API key, authorization header or database connection detail.

Adapter exceptions/messages are not propagated into the normalized result.

The adapter contract itself does not authorize provider submission or resubmission.

## Runtime boundary

This checkpoint remains persistence-provider-neutral and side-effect free except when a future caller supplies a concrete adapter implementation.

No concrete adapter exists in this checkpoint.

Because issue #16 remains unresolved:

- no Nivedge Supabase project is changed;
- no SQL/RPC is created;
- no database tables are mutated;
- no migration is applied;
- no queue/cron/background worker is enabled;
- no provider HTTP is enabled;
- no automatic broker retry/resubmission is enabled;
- PlaceAI remains untouched.
