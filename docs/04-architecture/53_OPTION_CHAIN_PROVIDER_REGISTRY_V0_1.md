# Option Chain Provider Registry v0.1

Date: 2026-10-16  
Status: development foundation  
Scope: NIVEDGE only

## Purpose

This boundary adds deterministic provider selection and read orchestration above the reviewed Option Chain provider registration layer without introducing a real vendor, transport, credential, retry loop or production market-data connection.

The registry is intentionally configuration-only. It exists so a future approved adapter can be selected by an exact reviewed identity while preserving the capability, rights, compliance and environment gates already established by the provider registration contract.

## Contract

Registry contract version:

`nivedge-option-chain-provider-registry/v1`

A `ReviewedOptionChainProviderRegistry` contains:

- one non-empty registry reference;
- zero or more reviewed provider registrations;
- unique registration references;
- unique provider references.

An empty registry is valid. It represents a deliberately disconnected configuration and cannot resolve a provider.

## Explicit selection only

`OptionChainProviderSelection` requires:

- an exact `providerReference`;
- an exact runtime environment (`development`, `preview` or `production`).

There is no default provider and no implicit priority order.

`resolveActiveOptionChainProviderFromRegistry(...)` validates the registry, validates injected provider identities, rejects duplicate injected identities, resolves the exact requested registration and exact injected implementation, then delegates to the existing registration activation gate.

The resolution step performs no provider read.

The following conditions fail before market-data access:

- unknown registry contract version;
- malformed registry reference;
- duplicate registration reference;
- duplicate provider reference in the registry;
- duplicate injected provider identity;
- no reviewed registration for the explicit selection;
- no injected implementation for the explicit selection;
- disabled registration;
- provider identity mismatch;
- runtime environment not explicitly allowlisted.

## Read orchestration

`readFreshOptionChainSnapshotFromRegistry(...)` resolves one explicit provider and performs one registered snapshot read through the existing layers:

1. registry validation;
2. exact provider selection;
3. provider registration activation/environment gate;
4. atomic provider snapshot read;
5. request identity validation;
6. market-data freshness evaluation;
7. reviewed provider capability validation;
8. optional exact complete-chain evidence binding.

The result preserves:

- registry reference;
- registration reference;
- provider reference;
- runtime environment;
- existing snapshot read result.

## No automatic fallback

If the explicitly selected provider returns `unavailable`, the registry read returns `unavailable`.

It does not try another registered provider automatically.

This is deliberate. Silent failover could change:

- source provenance;
- market-data rights;
- compliance scope;
- completeness capability;
- supported instruments or fields.

Any future fallback policy must therefore be a separately reviewed, explicit contract rather than an incidental loop over providers.

## Production disconnection

This foundation does not create or export a populated production registry and does not modify production `readOptionsWorkspace()`.

No code in this boundary contains:

- vendor URLs;
- API keys or secrets;
- HTTP/SDK transport;
- retries or polling;
- timers;
- persistence/database writes;
- Supabase access;
- broker execution;
- live trading;
- fabricated market values.

Issue #7 remains the gate for an approved/licensed market-data source and associated rights. Issue #16 remains the gate for dedicated NIVEDGE persistence/Auth infrastructure. Legal/broker blockers remain fail closed.

## Verification

`scripts/test-options-provider-registry.mjs` verifies:

- registry contract version pinning;
- registry and provider identity uniqueness;
- exact explicit selection;
- zero provider reads during resolution;
- exactly one selected-provider read;
- non-selected provider remains untouched;
- `unavailable` does not trigger automatic fallback;
- disabled and environment-ineligible registrations fail before read;
- missing registration/implementation fails before read;
- empty registry stays safely disconnected;
- transport/persistence/execution side-effect guards.

The regression is wired into the full NIVEDGE CI workflow.
