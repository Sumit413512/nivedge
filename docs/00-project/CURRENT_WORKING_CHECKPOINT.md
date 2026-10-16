# NIVEDGE Current Working Checkpoint

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary focus: Option Chain provider registry selection/read orchestration  
Project separation: NIVEDGE only; PlaceAI resources are forbidden.

## Latest merged baseline

- Main includes the India-first trader/Options UX and the current Paper Trading foundation.
- Paper Trading includes lifecycle/domain rules, retry-safe repository/CAS contracts, application service, market-data freshness, entry/exit fill policies and evaluators, non-applying open/close proposals, execution-friction/accounting, immutable setup snapshots, journal persistence/read models, portfolio/detail/list projections, mounted fail-closed user routes, verified owner scope and the verified user action contract.
- PR #136 is merged as `25d06732eb58d9e2f08b1c28b604ae90922e3184` and adds deterministic Start/Cancel/Close user action envelopes plus the verified non-applying action resolver.
- PR #137 is merged as `a4e17207db863be72e1924c74397ef99ca5abaeb` and adds the provider-neutral Indian Option Chain observation/freshness foundation.
- PR #141 is merged as `3679965ba1ae2d5f02db02e9eda63939129acf5a` and adds explicit complete-chain evidence, safe OI aggregation, completeness-bound PCR/Max Pain and completeness-gated workspace projections.
- PR #142 is merged as `415b669c54062720ffae54ac90245fa0ad3e7993` and adds the atomic provider-neutral observation + nullable completeness-evidence read boundary.
- PR #143 is merged as `9b4ff9986d37217940a7db2d46a597f74b6fd7e1` and adds reviewed/versioned provider capability metadata so transient responses cannot self-authorize complete-chain coverage.
- PR #144 is merged as `bfef9a877db5165610ce039f42d913b981199bee` and adds reviewed provider registration/activation, market-data-rights/compliance provenance and runtime-environment gating.
- PR #144 exact-head CI #460 and Cloudflare Preview #308 passed before merge.
- Main post-merge CI #461 completed successfully, including the complete regression suite, TypeScript, production build and runtime smoke.
- Main Cloudflare Development #75 completed successfully for `bfef9a877db5165610ce039f42d913b981199bee`, including Worker build/deploy, stable workers.dev route enablement and `/healthz` verification.

## Persistence isolation blocker

Issue #16 remains production-blocking for durable NIVEDGE Auth/database work.

The previously audited connected Supabase project contains PlaceAI-specific migrations/application work and must not be used by NIVEDGE.

Therefore:

- do not apply NIVEDGE M001 or any NIVEDGE DDL to that project;
- do not modify or delete PlaceAI data;
- do not point NIVEDGE runtime/Auth/persistence at that project;
- keep Paper Trades production routes at `persistence_unavailable / environment_unverified` until a dedicated NIVEDGE-only project is selected or created and safely rehearsed.

## Current branch

`feature/options-provider-registry`

This branch adds an explicit, transport-free registry boundary above reviewed provider registrations.

## Merged Option Chain safety model

Main now separately validates:

- canonical Option Chain observation shape;
- freshness;
- complete-chain evidence;
- completeness-gated PCR/Max Pain;
- provider capability version/provenance/scope;
- provider registration identity;
- activation state;
- market-data-rights provenance;
- compliance-review provenance;
- runtime-environment allowlisting.

The atomic provider snapshot boundary returns the canonical observation plus nullable completeness evidence from one injected read.

A normal fresh chain can expose local rows/ATM IV but never PCR or Max Pain.

Complete evidence requires separately supplied reviewed capability metadata with known contract versions, exact provider identity, review provenance, reviewed coverage reference and explicit underlying scope.

A runtime provider can be bound only when its exact reviewed registration is enabled for the requested environment and its injected provider identity matches that registration.

Production `readOptionsWorkspace()` remains disconnected and fabricated-data free.

## Current provider registry work

This branch introduces a provider-registry contract pinned to:

`nivedge-option-chain-provider-registry/v1`

A `ReviewedOptionChainProviderRegistry` contains:

- one registry reference;
- zero or more reviewed provider registrations;
- unique registration references;
- unique provider references.

An empty registry is valid and represents a deliberately disconnected configuration.

`OptionChainProviderSelection` requires an exact provider reference and exact runtime environment. There is no default provider, priority ordering or implicit provider discovery.

`resolveActiveOptionChainProviderFromRegistry(...)`:

- validates the reviewed registry;
- rejects duplicate registration/provider identities;
- validates injected provider identities;
- rejects duplicate injected provider references;
- requires an exact reviewed registration for the selected provider;
- requires an exact injected implementation for the selected provider;
- delegates activation/environment checks to the existing registration gate;
- performs zero provider reads while resolving.

`readFreshOptionChainSnapshotFromRegistry(...)` resolves one explicit provider and delegates to the existing registered snapshot read. It preserves registry, registration, provider and runtime-environment provenance.

If the selected provider returns `unavailable`, the result remains unavailable. The registry does not automatically try another provider.

This no-fallback rule prevents an outage from silently changing source provenance, market-data rights, compliance scope or completeness capability.

## Verification in this branch

`scripts/test-options-provider-registry.mjs` covers:

- registry contract version pinning;
- registry/reference validation;
- unique registration/provider identities;
- duplicate injected-provider rejection;
- explicit exact-provider selection;
- zero reads during resolution;
- exactly one selected-provider read;
- non-selected provider remaining untouched;
- unavailable result not triggering fallback;
- missing registration/implementation failing before read;
- disabled registration failing before read;
- production/environment-ineligible selection failing before read;
- empty registry remaining safely disconnected;
- source guards against transport, persistence, broker execution, timers and randomness.

The regression is wired into full NIVEDGE CI.

## Safety boundaries

No current branch work enables:

- a real market-data vendor;
- market-data HTTP/SDK transport;
- market-data credentials;
- endpoint URLs;
- retries, polling or provider failover;
- a populated production provider registry;
- Supabase/database writes;
- PlaceAI resources;
- broker order submission;
- live trading;
- automatic paper execution;
- fabricated market values;
- advertising integration.

## External production dependencies still unresolved

- Issue #16 — dedicated NIVEDGE Supabase/Auth project.
- Issue #7 — approved broker path and licensed/authorized market-data source with display/redistribution rights.
- Issue #6 — SEBI/legal operating-model sign-off.
- Issue #8 — protected main/ruleset availability under the repository plan.

These blockers must not be silently worked around in source code.

## Next execution

1. Run the exact branch regression/full CI for `feature/options-provider-registry`.
2. Run TypeScript, production build and runtime smoke through CI.
3. Deploy and health-probe the Cloudflare PR preview.
4. Fix any regression instead of bypassing a failed gate.
5. Merge only if the exact final head is green.
6. Verify post-merge main CI and Cloudflare Development.
7. After this transport-free orchestration boundary is complete, stop provider integration at issue #7 unless a further independent safety-only boundary is clearly useful without inventing a vendor, transport, credential or licensing path.
8. Keep issue #7, issue #16 and legal/broker blockers fail closed until genuinely resolved.
