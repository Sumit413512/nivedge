# Option Chain Provider Registration v0.1

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary product: Indian options traders  
Status: Reviewed provider registration/activation boundary; no real market-data provider registered or activated.

## Purpose

Reviewed capability metadata establishes what a provider is allowed to claim, but capability metadata alone must not make an arbitrary injected adapter usable at runtime.

This checkpoint adds a separate registration/activation gate that binds:

- one identified injected adapter;
- one reviewed provider identity;
- one reviewed capability record;
- one explicit runtime activation state;
- one allowed runtime environment set;
- market-data-rights provenance;
- compliance-review provenance.

The boundary remains provider-neutral and contains no vendor transport, credentials or secrets.

## Registration contract version

The supported registration contract is pinned to:

`nivedge-option-chain-provider-registration/v1`

Unknown versions fail closed.

## Reviewed registration

`ReviewedOptionChainProviderRegistration` contains:

- exact registration contract version;
- non-empty registration reference;
- exact provider reference;
- normalized reviewed provider capabilities;
- explicit activation state.

The registration provider reference must exactly match the provider reference already carried by the reviewed capability record.

This prevents capability metadata reviewed for one provider identity from being attached to another registration.

## Activation states

### `disabled`

A disabled registration carries a non-empty `reasonReference` describing the blocker or decision that keeps the provider unavailable.

A disabled registration cannot produce an active runtime binding.

The gate rejects it before any provider read occurs.

### `enabled`

An enabled registration requires all of the following:

- non-empty activation reference;
- non-empty market-data-rights reference;
- non-empty compliance-review reference;
- at least one allowed runtime environment.

Supported runtime environments are explicitly versioned as:

- `development`;
- `preview`;
- `production`.

Unsupported and duplicate environment declarations fail closed.

An enabled registration does not imply that any NIVEDGE production registration currently exists. This checkpoint defines the contract only.

## Identified injected provider

`IdentifiedOptionChainSnapshotProvider` wraps:

- a non-empty provider reference;
- the injected provider-neutral `OptionChainSnapshotProvider` implementation.

`bindActiveOptionChainSnapshotProvider(...)` compares the injected adapter identity with the reviewed registration identity.

A mismatch fails before a provider read.

This is the runtime identity boundary missing from capability metadata alone.

## Environment gate

Binding also requires one requested runtime environment.

The requested environment must be present in the registration's enabled environment list.

For example, a registration reviewed for development/preview cannot be reused in production merely because the same adapter object is available there.

## Active binding

A successful `ActiveOptionChainProviderBinding` carries:

- registration reference;
- provider reference;
- runtime environment;
- reviewed capabilities;
- injected provider.

It contains no secret or transport configuration.

## Registered read

`readFreshRegisteredOptionChainSnapshot(...)` accepts only an already-active binding.

It delegates to the existing atomic provider read with the binding's reviewed capabilities, preserving all previous controls:

- exactly one injected provider read;
- request underlying/expiry identity;
- canonical observation validation;
- shared freshness policy;
- reviewed complete-coverage capability gating;
- exact completeness-evidence binding;
- stale/future evidence suppression.

The result wraps the underlying read with registration reference, provider reference and runtime environment for future audit/provenance use.

## Partial providers remain partial

Runtime registration controls whether an adapter may be used; it does not upgrade its data semantics.

A provider registered with `partial_or_unknown` coverage remains unable to return accepted complete-chain evidence.

Registration and completeness are separate gates.

## Production boundary

No real registration is created in production by this checkpoint.

Production `readOptionsWorkspace()` remains disconnected.

This checkpoint does not:

- select a market-data vendor;
- claim that any real data license or redistribution right exists;
- activate provider HTTP/SDK transport;
- add endpoint URLs;
- load API keys/tokens;
- add retries or polling;
- write to Supabase/database;
- submit broker orders;
- enable live trading;
- access PlaceAI resources.

Issue #7 still gates the real broker/market-data decision and rights review. Issue #16 still blocks NIVEDGE Auth/persistence until a dedicated NIVEDGE-only Supabase project is available.

## Verification

`scripts/test-options-provider-registration.mjs` verifies:

- registration contract version pinning;
- disabled registration blocker provenance;
- disabled fail-before-read behavior;
- exact provider identity binding;
- capability/provider identity consistency;
- activation/reference validation;
- market-data-rights provenance requirement;
- compliance-review provenance requirement;
- runtime environment allowlisting;
- duplicate/unsupported environment rejection;
- production rejection when registration is development/preview only;
- registered fresh-read provenance;
- exactly one underlying provider call;
- complete metrics remain capability/evidence gated;
- partial registered providers remain partial;
- source guards against transport, persistence, broker execution, timers and randomness.

The regression is wired into full NIVEDGE CI.
