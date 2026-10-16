# NIVEDGE Current Working Checkpoint

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary focus: Option Chain provider registration/activation gate  
Project separation: NIVEDGE only; PlaceAI resources are forbidden.

## Latest merged baseline

- Main includes the India-first trader/Options UX and the current Paper Trading foundation.
- Paper Trading includes lifecycle/domain rules, retry-safe repository/CAS contracts, application service, market-data freshness, entry/exit fill policies and evaluators, non-applying open/close proposals, execution-friction/accounting, immutable setup snapshots, journal persistence/read models, portfolio/detail/list projections, mounted fail-closed user routes, verified owner scope and the verified user action contract.
- PR #136 is merged as `25d06732eb58d9e2f08b1c28b604ae90922e3184` and adds deterministic Start/Cancel/Close user action envelopes plus the verified non-applying action resolver.
- PR #137 is merged as `a4e17207db863be72e1924c74397ef99ca5abaeb` and adds the provider-neutral Indian Option Chain observation/freshness foundation.
- PR #141 is merged as `3679965ba1ae2d5f02db02e9eda63939129acf5a` and adds explicit complete-chain evidence, safe OI aggregation, completeness-bound PCR/Max Pain and completeness-gated workspace projections.
- PR #142 is merged as `415b669c54062720ffae54ac90245fa0ad3e7993` and adds the atomic provider-neutral observation + nullable completeness-evidence read boundary.
- PR #143 is merged as `9b4ff9986d37217940a7db2d46a597f74b6fd7e1` and adds reviewed/versioned provider capability metadata so transient responses cannot self-authorize complete-chain coverage.
- PR #143 exact-head CI #458 and Cloudflare Preview #306 passed before merge.
- Main post-merge CI #459 and Cloudflare Development #74 both completed successfully, including production build/runtime smoke and Cloudflare development health probing.

## Persistence isolation blocker

Issue #16 remains production-blocking for durable NIVEDGE Auth/database work.

The previously audited connected Supabase project contains PlaceAI-specific migrations/application work and must not be used by NIVEDGE.

Therefore:

- do not apply NIVEDGE M001 or any NIVEDGE DDL to that project;
- do not modify or delete PlaceAI data;
- do not point NIVEDGE runtime/Auth/persistence at that project;
- keep Paper Trades production routes at `persistence_unavailable / environment_unverified` until a dedicated NIVEDGE-only project is selected or created and safely rehearsed.

## Current branch

`feature/options-provider-registration`

This branch separates reviewed provider capability from actual runtime activation.

## Merged Option Chain safety model

Main now separately validates:

- canonical Option Chain observation shape;
- freshness;
- complete-chain evidence;
- completeness-gated PCR/Max Pain;
- provider capability version/provenance/scope.

The atomic provider snapshot boundary returns the canonical observation plus nullable completeness evidence from one injected read.

A normal fresh chain can expose local rows/ATM IV but never PCR or Max Pain.

Complete evidence requires separately supplied reviewed capability metadata with:

- known capability/evidence contract versions;
- exact provider reference;
- review provenance;
- complete-evidence coverage mode;
- exact reviewed coverage reference;
- explicit supported underlying scope.

Production `readOptionsWorkspace()` remains disconnected and fabricated-data free.

## Current provider registration work

This branch introduces a provider-registration contract pinned to:

`nivedge-option-chain-provider-registration/v1`

A `ReviewedOptionChainProviderRegistration` binds:

- one registration reference;
- one exact provider identity;
- one reviewed capability record;
- one explicit activation state.

Registration provider identity must match the capability provider identity.

Activation modes:

- `disabled` — requires blocker/reason provenance and cannot produce a runtime binding;
- `enabled` — requires activation provenance, market-data-rights provenance, compliance-review provenance, and an explicit runtime-environment allowlist.

Supported runtime environments are:

- development;
- preview;
- production.

No registration is automatically enabled for production.

`IdentifiedOptionChainSnapshotProvider` pairs an injected provider implementation with an explicit provider reference.

`bindActiveOptionChainSnapshotProvider(...)` requires:

- valid reviewed registration;
- exact injected-provider identity match;
- enabled registration state;
- requested environment present in the registration allowlist.

Disabled, mismatched or environment-ineligible registrations fail before any provider read occurs.

`readFreshRegisteredOptionChainSnapshot(...)` accepts only an active binding and delegates through the existing atomic snapshot reader with the registration's reviewed capabilities. Its result wraps registration/provider/environment provenance around the validated read.

Runtime registration does not upgrade data semantics. A registered provider whose capability is `partial_or_unknown` remains unable to unlock complete-chain metrics.

## Verification in this branch

`scripts/test-options-provider-registration.mjs` covers:

- registration contract version pinning;
- disabled blocker provenance;
- disabled fail-before-read behavior;
- exact provider identity binding;
- registration/capability provider consistency;
- activation-reference validation;
- market-data-rights provenance requirement;
- compliance-review provenance requirement;
- environment allowlisting;
- duplicate/unsupported environment rejection;
- production rejection for a development/preview-only registration;
- registered read provenance;
- exactly one underlying provider call;
- complete metrics remaining capability/evidence gated;
- registered partial providers remaining partial;
- source guards against transport, persistence, broker execution, timers and randomness.

The regression is wired into full NIVEDGE CI.

## Safety boundaries

No current branch work enables:

- a real market-data vendor;
- market-data HTTP/SDK transport;
- market-data credentials;
- endpoint URLs;
- retries or polling;
- Supabase/database writes;
- PlaceAI resources;
- broker order submission;
- live trading;
- automatic paper execution;
- fabricated market values.

## External production dependencies still unresolved

- Issue #16 — dedicated NIVEDGE Supabase/Auth project.
- Issue #7 — approved broker path and licensed/authorized market-data source with display/redistribution rights.
- Issue #6 — SEBI/legal operating-model sign-off.
- Issue #8 — protected main/ruleset availability under the repository plan.

These blockers must not be silently worked around in source code.

## Next execution

1. Run full CI, TypeScript, production build/runtime smoke for `feature/options-provider-registration`.
2. Deploy and health-probe the Cloudflare PR preview.
3. Fix any regression instead of bypassing a failed gate.
4. Merge only if the exact final head is green.
5. Verify post-merge main CI and Cloudflare Development.
6. Continue with an independent provider-registry selection/read-orchestration boundary only if it can remain transport-free and production-disconnected; otherwise stop at the external issue #7 gate rather than inventing a vendor path.
7. Keep issue #7, issue #16 and legal/broker blockers fail closed until genuinely resolved.
