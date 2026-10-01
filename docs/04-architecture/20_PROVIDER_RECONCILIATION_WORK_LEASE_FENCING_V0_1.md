# Provider Reconciliation Work Claim, Lease and Fencing v0.1

Date: 2026-10-01
Gate: 4 — Development Foundation

## Purpose

Nivedge now defines pure concurrency semantics for reconciliation work so multiple server instances cannot legitimately process the same scheduled work item at the same time.

This checkpoint does not implement a database row lock, queue consumer, timer, cron job or provider HTTP client. It defines the deterministic ownership contract that a future runtime/persistence layer must enforce atomically.

## Lease model

A reconciliation work lease contains:

- work reference;
- non-secret claimant/worker reference;
- monotonic fencing generation;
- claim timestamp;
- exclusive expiry timestamp;
- lease-policy reference;
- deterministic lease reference.

Lease validity is the half-open interval:

`claimedAt <= time < expiresAt`.

At the exact `expiresAt` instant, the lease is expired.

## Fencing generation

The first successful claim uses generation 1.

Every takeover after expiry or cooperative release increments the generation:

`1 -> 2 -> 3 -> ...`.

A worker holding generation N cannot complete or release work once generation N+1 has become current.

This is the core stale-worker fencing invariant.

## Claim modes

### Initial claim

A previously unclaimed scheduled work item becomes running and receives generation 1.

The work `startedAt` timestamp is set once, from the first successful claim.

### Expired reclaim

When the active lease has expired, another worker may reclaim the already-running work.

The new claim:

- increments the fencing generation;
- preserves the original work `startedAt`;
- records the displaced lease/generation in audit evidence.

### Released reclaim

A current owner may cooperatively release its lease before expiry.

Another worker may claim immediately at or after the release timestamp using the next fencing generation.

Released reclaim is explicitly distinguished from first-ever claim and expiry takeover in audit semantics.

## Busy rule

While an active lease is valid, competing claim attempts return a deterministic `busy` decision.

The pure layer does not spin, sleep or retry.

Retry timing belongs to a future runtime scheduler and must not create a second logical work item.

## Lease renewal

The current owner may renew only while its lease is still valid.

Renewal:

- requires the same lease policy that created the active lease;
- retains the same fencing generation;
- issues fresh lease evidence/reference;
- must strictly extend the expiry time;
- never shortens or rewrites an equivalent lease.

A pre-renewal lease reference becomes stale once the renewed lease reference becomes current.

Persistence therefore must validate both fencing generation and active lease reference for ownership-sensitive writes.

Renewal at the exact expiry boundary is rejected.

## Cooperative release

The current owner may release only while its lease remains valid.

Release:

- clears active ownership;
- retains the latest fencing generation;
- records `lastReleasedAt`;
- does not move the work back to `scheduled`;
- allows a new worker to reclaim the running work using the next generation.

A stale or expired owner cannot release another worker's ownership.

## Completion ownership

Provider reconciliation completion is allowed only when:

- the work item is valid and running;
- the supplied lease is the current active lease;
- the lease reference, claimant and fencing generation match current state;
- the lease has not expired at the provider observation `checkedAt`;
- the lease policy matches;
- the existing reconciliation-cycle durable-state checks also pass.

A stale or expired worker receives a pure rejection before the provider observation can reach the domain completion path.

Completion then clears active ownership while retaining the latest generation and completion/release time.

## Crash recovery

If a worker crashes without release:

1. the work remains `running`;
2. the active lease remains valid until `expiresAt`;
3. competing workers see `busy` during that interval;
4. at `expiresAt`, another worker may reclaim with generation N+1;
5. the crashed worker's old generation is permanently stale.

No automatic order resubmission is involved. This mechanism only coordinates authoritative reconciliation reads.

## Persistence atomicity requirement

The pure functions calculate valid next states, but they cannot make a cross-process claim atomic by themselves.

A future persistence implementation must use a transaction, compare-and-set, row lock or equivalent atomic primitive over the work ownership state.

At minimum, ownership-sensitive writes must bind:

- `workReference`;
- current `latestGeneration`;
- current `activeLease.leaseReference` (or expected absence);
- intended next generation/reference.

Two workers racing from the same old state may both calculate the same candidate generation in memory. Only one persistence compare-and-set may succeed. The loser must reload current state and follow the resulting busy/stale decision.

A database implementation that only writes the calculated lease without an atomic precondition would violate this contract.

## Chronology

No function invents current time.

Claim, renewal, release and completion timestamps are explicit timezone-aware inputs.

Required ordering includes:

- claim cannot predate work scheduling;
- reclaim cannot predate original work start;
- claim after cooperative release cannot predate `lastReleasedAt`;
- renewal cannot occur after or at expiry;
- release cannot occur after or at expiry;
- completion cannot occur after or at expiry;
- lease expiry must be strictly later than its claim timestamp.

Provider-local callback timestamps remain irrelevant to lease chronology.

## Lease policy

A lease policy carries:

- stable policy reference;
- positive safe-integer lease duration in seconds.

Renewal/release/completion must use the same policy reference that created the active lease.

A future policy change applies to a new claim/reclaim, not retroactively to ownership already issued under another policy.

## Audit evidence

Lease decisions emit secret-free deterministic audit envelopes for:

- claim;
- expired/released reclaim;
- busy contention;
- non-claimable completed work;
- renewal/rejection;
- release/rejection;
- completion/rejection.

Audit evidence includes safe operational references such as work, claimant, generation, lease reference, expiry and decision reason.

It excludes:

- provider response bodies;
- authorization headers;
- API keys;
- broker tokens/secrets;
- credential-bundle references.

All lease audit envelopes preserve:

- `authoritativeExecutionEvidence: false`;
- `automaticResubmissionAllowed: false`.

## Runtime boundary

This checkpoint remains pure and side-effect free.

Until the dedicated Nivedge persistence environment is available and issue #16 is resolved:

- no Supabase/database mutation is enabled;
- no queue/cron/background-worker implementation is enabled;
- no provider HTTP is performed;
- no broker credential is read;
- no automatic order retry/resubmission is authorized;
- PlaceAI remains isolated and untouched.
