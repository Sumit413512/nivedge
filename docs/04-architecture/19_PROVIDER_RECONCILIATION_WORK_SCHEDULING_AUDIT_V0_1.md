# Provider Reconciliation Work Scheduling and Audit v0.1

Date: 2026-10-01
Gate: 4 — Development Foundation

## Purpose

Nivedge now has pure scheduling semantics for reconciliation work so repeated callbacks, recovery requests, periodic checks and manual rechecks can be coordinated without creating duplicate provider lookups or losing audit evidence.

This checkpoint does not implement a queue service, timer, database table or provider HTTP client. It defines the deterministic server-side contract that those runtime layers must later persist and execute.

## Request sources

Supported reconciliation request reasons are:

- `ambiguous_submission_recovery`;
- `periodic_recheck`;
- `manual_recheck`;
- `provider_callback`.

Every non-callback request must carry a stable caller-supplied request reference.

A callback request derives its stable request reference from the normalized callback trigger reference, which itself is bound to the callback payload fingerprint.

No function invents current time. Every scheduling/start/completion time must be supplied explicitly as a timezone-aware server timestamp.

## Durable reconciliation identity

Scheduling derives a deterministic reconciliation identity from the current durable:

- execution intent ID;
- submission attempt ID;
- broker connection ID;
- provider code;
- canonical Nivedge provider-correlation reference.

That identity is re-derived from the durable reconciliation context rather than trusted from caller data.

## Deduplication rules

### Exact callback duplicate

The same callback payload fingerprint for the same durable reconciliation identity is idempotent.

Once that fingerprint is represented by an existing work item, a replay is returned as `exact_callback_duplicate`, even when the prior work has already completed.

### Exact non-callback request duplicate

The same stable non-callback request reference for the same durable reconciliation identity is also idempotent across time.

A caller retry cannot create a new work item merely because a repeat-throttle interval has elapsed.

### In-flight coalescing

When any reconciliation work for the same durable identity is already `scheduled` or `running`, later requests coalesce behind that work item.

This applies across request sources because one authoritative provider reconciliation lookup is sufficient to wake the durable state machine.

### Recent completed server work

Non-callback recovery/manual/periodic requests may be coalesced behind recently completed work according to an explicit scheduling-policy interval.

The scheduling layer does not invent the interval. The caller must provide:

- a policy reference;
- `minimumServerRepeatIntervalSeconds`.

The exact cutoff is eligible for new work; only requests strictly inside the interval are coalesced.

### New callback fingerprint

A different callback fingerprint bypasses the recent-completed server interval because it may represent new provider-side activity.

It still does not bypass an already in-flight reconciliation and it still cannot become execution truth directly.

## Chronology rules

Scheduling must not predate the durable submission/reconciliation timing evidence already stored on the attempt.

For callback requests:

`request.requestedAt >= callbackTrigger.receivedAt`.

Work lifecycle is monotonic:

`requestedAt <= scheduledAt <= startedAt <= completedAt`.

Completion time is the authoritative reconciliation observation `checkedAt`, not a provider-local callback timestamp.

## Work lifecycle

A work item moves only through:

`scheduled -> running -> completed`.

A completed work item retains only a normalized reconciliation outcome summary:

- `matched`, optionally with the normalized execution status;
- `still_unknown`;
- `conflict`.

The raw provider response body is not retained inside the work item or audit envelope by this layer.

## Audit envelope

Every scheduling decision and lifecycle transition emits an immutable pure audit envelope.

Event types are:

- `reconciliation_work_scheduled`;
- `reconciliation_work_deduplicated`;
- `reconciliation_work_deferred`;
- `reconciliation_work_started`;
- `reconciliation_work_completed`.

The envelope records safe references required to explain the decision:

- execution intent;
- submission attempt;
- broker connection;
- provider;
- canonical provider correlation;
- request reason/reference;
- scheduling policy;
- reconciliation identity/dedup key;
- work/cycle references where applicable;
- callback trigger/fingerprint where applicable;
- duplicate/defer reason;
- normalized completion outcome summary.

It deliberately excludes:

- raw callback/provider response bodies;
- authorization headers;
- API keys;
- provider tokens/secrets;
- credential-bundle references.

All audit envelopes retain:

- `authoritativeExecutionEvidence: false`;
- `automaticResubmissionAllowed: false`.

The audit record explains reconciliation orchestration; it does not itself prove an execution/fill outcome.

## Fail-closed validation

Existing work evidence is revalidated before it can influence a new scheduling decision.

The scheduler rejects malformed or forged work evidence including:

- identity references that do not match the stored reconciliation cycle;
- dedup keys that do not match the request source/fingerprint;
- callback work without the exact callback-trigger binding;
- server work carrying callback state;
- invalid lifecycle timestamp ordering;
- inconsistent scheduled/running/completed evidence.

## Runtime/persistence boundary

This checkpoint remains pure and side-effect free.

A future runtime queue/persistence layer must atomically enforce the same logical invariants when issue #16 is resolved, including uniqueness for request/dedup references and safe work-state transitions.

Until then:

- no Supabase/database mutation is enabled;
- no timers/background workers are enabled by this module;
- no provider HTTP is performed;
- no broker credentials are read;
- no automatic retry or resubmission is authorized;
- PlaceAI remains isolated and untouched.
