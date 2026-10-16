# NIVEDGE Current Working Checkpoint

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary focus: Indian Option Chain provider coverage boundary  
Project separation: NIVEDGE only; PlaceAI resources are forbidden.

## Latest merged baseline

- Main includes the India-first trader/Options UX and the current Paper Trading foundation.
- Paper Trading includes lifecycle/domain rules, retry-safe repository/CAS contracts, application service, market-data freshness, entry/exit fill policies and evaluators, non-applying open/close proposals, execution-friction/accounting, immutable setup snapshots, journal persistence/read models, portfolio/detail/list projections, mounted fail-closed user routes, verified owner scope and the verified user action contract.
- PR #136 is merged as `25d06732eb58d9e2f08b1c28b604ae90922e3184` and adds deterministic Start/Cancel/Close user action envelopes plus the verified non-applying action resolver.
- PR #137 is merged as `a4e17207db863be72e1924c74397ef99ca5abaeb` and adds the provider-neutral Indian Option Chain observation/freshness foundation.
- PR #141 is merged as `3679965ba1ae2d5f02db02e9eda63939129acf5a` and adds explicit complete-chain evidence, safe OI aggregation, completeness-bound PCR/Max Pain and completeness-gated workspace projections.
- PR #141 final-head CI, production build/runtime smoke and Cloudflare preview health all passed before merge. Main post-merge CI #455 and Cloudflare Development #72 were started immediately after merge and remain the post-merge verification baseline for that commit.

## Persistence isolation blocker

Issue #16 remains production-blocking for durable NIVEDGE Auth/database work.

The previously audited connected Supabase project contains PlaceAI-specific migrations/application work and must not be used by NIVEDGE.

Therefore:

- do not apply NIVEDGE M001 or any NIVEDGE DDL to that project;
- do not modify or delete PlaceAI data;
- do not point NIVEDGE runtime/Auth/persistence at that project;
- keep Paper Trades production routes at `persistence_unavailable / environment_unverified` until a dedicated NIVEDGE-only project is selected or created and safely rehearsed.

## Current branch

`feature/options-chain-provider-coverage`

This branch carries completeness capability through the provider-neutral Option Chain read boundary without mounting a market-data vendor.

## Merged completeness rules

Main now separates freshness from completeness:

- a fresh Option Chain permit proves the observation is current enough under policy;
- a normal fresh permit does not prove full strike coverage;
- generic fresh workspace projection always keeps PCR and Max Pain unavailable;
- `CompleteOptionChainEvidence` is bound to exact underlying, expiry, source observation, timestamp, strike count and strike bounds;
- only `createOptionsWorkspaceFromCompleteFreshChain(...)` can expose completeness-gated PCR/Max Pain;
- ATM IV remains a local ATM-row metric and does not imply full-chain coverage.

Production `readOptionsWorkspace()` remains disconnected and fabricated-data free.

## Current provider coverage work

This branch adds an additive atomic provider-neutral snapshot contract:

- `OptionChainProviderSnapshot` contains the canonical `observation` plus `completenessEvidence`;
- `completenessEvidence: null` explicitly represents partial or unknown strike coverage;
- `OptionChainSnapshotProvider.readOptionChainSnapshot(...)` returns the observation and optional evidence from one adapter call;
- existing `OptionChainProvider` / `readFreshOptionChain(...)` remains compatible and cannot claim completeness by itself.

`readFreshOptionChainSnapshot(...)`:

- normalizes the underlying/expiry request;
- performs exactly one injected provider read;
- rejects mismatched underlying or concrete expiry;
- validates the observation and shared freshness policy;
- re-binds supplied completeness evidence to the normalized observation from the same read;
- returns explicit `fresh`, `stale`, `future` or `unavailable` state;
- carries evidence only on the fresh path.

`createOptionsWorkspaceFromFreshSnapshot(...)` selects the safe workspace projection automatically:

- null evidence -> generic fresh projection -> PCR/Max Pain unavailable;
- valid exact evidence -> completeness-gated projection -> PCR/Max Pain may be derived;
- stale/future data cannot enter this fresh projection path.

## Verification in this branch

`scripts/test-options-provider-coverage.mjs` covers:

- exactly one atomic provider read;
- normalized request delivery;
- partial/unknown coverage remaining null;
- partial fresh workspace keeping PCR/Max Pain unavailable;
- complete fresh workspace exposing completeness-gated metrics;
- nearest-expiry null request behavior;
- stale evidence suppression;
- unavailable state;
- mismatched completeness evidence rejection;
- underlying and concrete-expiry isolation;
- source guards against HTTP/vendor SDK, Supabase/database, broker execution, timers and randomness.

The new regression is wired into the full NIVEDGE CI chain.

## Safety boundaries

No current branch work enables:

- market-data vendor HTTP or SDK calls;
- external credentials;
- Supabase/database writes;
- PlaceAI resources;
- broker order submission;
- live trading;
- automatic paper execution;
- polling/retry loops;
- fabricated market values.

## External production dependencies still unresolved

- Issue #16 — dedicated NIVEDGE Supabase/Auth project.
- Issue #7 — approved broker path and licensed/authorized market-data source with display/redistribution rights.
- Issue #6 — SEBI/legal operating-model sign-off.
- Issue #8 — protected main/ruleset availability under the repository plan.

These blockers must not be silently worked around in source code.

## Next execution

1. Run full CI, TypeScript, production build and runtime smoke for the provider-coverage branch.
2. Deploy and health-probe the Cloudflare PR preview.
3. Fix any regression instead of bypassing a failed gate.
4. Merge only if the exact final head is green.
5. Verify post-merge main CI and Cloudflare Development.
6. Continue the next independent Options hardening batch by defining reviewed provider capability metadata/versioning for coverage semantics, without selecting or activating a vendor until issue #7 is resolved.
7. Keep issue #7, issue #16 and legal/broker blockers fail closed until genuinely resolved.
