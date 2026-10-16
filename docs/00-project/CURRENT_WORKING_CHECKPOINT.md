# NIVEDGE Current Working Checkpoint

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary focus: reviewed/versioned Option Chain provider capabilities  
Project separation: NIVEDGE only; PlaceAI resources are forbidden.

## Latest merged baseline

- Main includes the India-first trader/Options UX and the current Paper Trading foundation.
- Paper Trading includes lifecycle/domain rules, retry-safe repository/CAS contracts, application service, market-data freshness, entry/exit fill policies and evaluators, non-applying open/close proposals, execution-friction/accounting, immutable setup snapshots, journal persistence/read models, portfolio/detail/list projections, mounted fail-closed user routes, verified owner scope and the verified user action contract.
- PR #136 is merged as `25d06732eb58d9e2f08b1c28b604ae90922e3184` and adds deterministic Start/Cancel/Close user action envelopes plus the verified non-applying action resolver.
- PR #137 is merged as `a4e17207db863be72e1924c74397ef99ca5abaeb` and adds the provider-neutral Indian Option Chain observation/freshness foundation.
- PR #141 is merged as `3679965ba1ae2d5f02db02e9eda63939129acf5a` and adds explicit complete-chain evidence, safe OI aggregation, completeness-bound PCR/Max Pain and completeness-gated workspace projections.
- PR #142 is merged as `415b669c54062720ffae54ac90245fa0ad3e7993` and adds the atomic provider-neutral observation + nullable completeness-evidence read boundary.
- PR #142 exact-head CI #456 and Cloudflare Preview #304 passed before merge.
- Main post-merge CI #457 and Cloudflare Development #73 both completed successfully, including production build/runtime smoke and Cloudflare development health probing.

## Persistence isolation blocker

Issue #16 remains production-blocking for durable NIVEDGE Auth/database work.

The previously audited connected Supabase project contains PlaceAI-specific migrations/application work and must not be used by NIVEDGE.

Therefore:

- do not apply NIVEDGE M001 or any NIVEDGE DDL to that project;
- do not modify or delete PlaceAI data;
- do not point NIVEDGE runtime/Auth/persistence at that project;
- keep Paper Trades production routes at `persistence_unavailable / environment_unverified` until a dedicated NIVEDGE-only project is selected or created and safely rehearsed.

## Current branch

`feature/options-provider-capabilities`

This branch prevents a transient provider response from self-authorizing a complete-chain claim.

## Merged Option Chain safety model

Main now enforces separate facts for:

- canonical observation validity;
- freshness;
- complete-chain evidence;
- workspace projection.

A normal fresh chain can expose local rows/ATM IV but never PCR or Max Pain.

Complete-chain evidence is bound to exact underlying, expiry, source observation, timestamp, strike count and strike bounds.

The atomic provider snapshot boundary returns:

- canonical `observation`;
- `completenessEvidence`, where `null` explicitly means partial/unknown coverage.

`readFreshOptionChainSnapshot(...)` performs one injected provider read, validates request identity/freshness and carries complete evidence only on the fresh path.

Production `readOptionsWorkspace()` remains disconnected and fabricated-data free.

## Current provider capability work

This branch adds a separate static provider-capability contract owned by NIVEDGE review/configuration rather than by the transient provider response.

Supported versions are pinned to:

- `nivedge-option-chain-provider-capabilities/v1`;
- `nivedge-complete-option-chain-evidence/v1`.

Unknown versions fail closed.

`ReviewedOptionChainProviderCapabilities` contains:

- exact capability contract version;
- non-empty provider reference;
- non-empty review reference;
- explicit coverage mode.

Coverage modes:

- `partial_or_unknown` — cannot authorize complete evidence;
- `complete_evidence` — pins the evidence contract version, exact reviewed `coverageReference`, and the supported Indian-options underlyings for which full-chain assertions are allowed.

Complete evidence is accepted only when:

- capability metadata is supplied separately from the provider response;
- capability mode is `complete_evidence`;
- the observation underlying is inside the reviewed capability scope;
- evidence `coverageReference` exactly matches the reviewed capability;
- evidence independently binds to the exact normalized observation.

No capability metadata is the safe default. Partial snapshots with `completenessEvidence: null` continue to work without any capability record.

A provider response that includes completeness evidence without separately supplied reviewed capability metadata now fails closed.

Fresh atomic results preserve normalized `providerCapabilities` for future audit/provenance use.

## Verification in this branch

`scripts/test-options-provider-capabilities.mjs` covers:

- provider capability version pinning;
- complete-evidence contract version pinning;
- provider/review provenance requirements;
- explicit partial/unknown mode;
- complete-coverage underlying scope;
- duplicate/unsupported underlying rejection;
- exact coverage-reference matching;
- no-capability rejection;
- partial-capability rejection;
- unknown capability mode rejection.

`scripts/test-options-provider-coverage.mjs` is hardened to verify:

- partial snapshots remain valid with no capability metadata;
- complete snapshots require a separately supplied reviewed capability record;
- normalized capability provenance is preserved on fresh results;
- stale complete observations still do not carry completeness into a fresh workspace projection;
- exact observation/evidence binding remains enforced after capability authorization.

Both regressions are wired into the full CI chain.

## Safety boundaries

No current branch work enables:

- market-data vendor HTTP or SDK calls;
- market-data credentials;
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

1. Run full CI, TypeScript, production build/runtime smoke for `feature/options-provider-capabilities`.
2. Deploy and health-probe the Cloudflare PR preview.
3. Fix any regression instead of bypassing a failed gate.
4. Merge only if the exact final head is green.
5. Verify post-merge main CI and Cloudflare Development.
6. Continue the next independent hardening batch by defining an explicit provider-registration/activation gate that can bind reviewed capability metadata to a future approved adapter without adding transport, secrets or vendor selection.
7. Keep issue #7, issue #16 and legal/broker blockers fail closed until genuinely resolved.
