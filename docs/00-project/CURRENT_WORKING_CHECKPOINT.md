# NIVEDGE Current Working Checkpoint

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary focus: Indian Option Chain completeness and chain-wide metrics  
Project separation: NIVEDGE only; PlaceAI resources are forbidden.

## Latest merged baseline

- Main includes the India-first trader/Options UX and the current Paper Trading foundation.
- Paper Trading includes lifecycle/domain rules, retry-safe repository/CAS contracts, application service, market-data freshness, entry/exit fill policies and evaluators, non-applying open/close proposals, execution-friction/accounting, immutable setup snapshots, journal persistence/read models, portfolio/detail/list projections, mounted fail-closed user routes, verified owner scope and the verified user action contract.
- PR #136 is merged as `25d06732eb58d9e2f08b1c28b604ae90922e3184` and adds deterministic Start/Cancel/Close user action envelopes plus the verified non-applying action resolver. Close still requires market evaluation; no paper mutation is automatically executed.
- PR #137 is merged as `a4e17207db863be72e1924c74397ef99ca5abaeb` and adds the provider-neutral Indian Option Chain data foundation.
- PR #137 verification passed full CI, TypeScript, production build, runtime smoke and Cloudflare preview health. Its Vercel preview was protected by Vercel Authentication, so no false browser-application pass was claimed from that protected preview.

## Persistence isolation blocker

Issue #16 remains production-blocking for durable NIVEDGE Auth/database work.

The previously audited connected Supabase project contains PlaceAI-specific migrations/application work and must not be used by NIVEDGE.

Therefore:

- do not apply NIVEDGE M001 or any NIVEDGE DDL to that project;
- do not modify or delete PlaceAI data;
- do not point NIVEDGE runtime/Auth/persistence at that project;
- keep Paper Trades production routes at `persistence_unavailable / environment_unverified` until a dedicated NIVEDGE-only project is selected or created and safely rehearsed.

## Current branch

`feature/options-chain-coverage-metrics`

Open PR: #141 — `feat(options): add completeness-bound chain metrics`.

This branch hardens the provider-neutral Option Chain layer without bypassing issue #7 or activating any external market-data vendor.

## Merged Option Chain data foundation

Main now contains a canonical provider-neutral observation contract for:

- NIFTY;
- BANKNIFTY;
- FINNIFTY;
- NSE / NFO;
- exact expiry;
- underlying price;
- optional India VIX;
- source identity and observation/receipt timestamps;
- strike rows with call/put LTP, bid/ask, volume, OI, Change in OI, IV and Greeks.

The boundary fails closed on malformed dates, invalid prices, duplicate strikes, invalid books, unsafe OI/volume, invalid delta, non-finite Greeks and invalid timestamp chronology.

Option Chain reads reuse the shared NIVEDGE market-data freshness policy and perform exactly one injected provider read. Returned underlying and requested concrete expiry are bound exactly. Results are explicit `fresh`, `stale`, `future` or `unavailable`.

Production `readOptionsWorkspace()` remains deliberately disconnected and fabricated-data free until an approved/licensed adapter is reviewed.

## Current completeness-evidence work

A raw Option Chain observation may be valid while still containing only part of the tradable strike set. NIVEDGE must not treat chain-wide metrics as authoritative merely because a partial response looks contiguous.

PR #141 therefore adds a separate `CompleteOptionChainEvidence` contract. A future reviewed provider adapter must explicitly bind completeness to:

- exact underlying;
- exact expiry;
- exact provider/source observation reference;
- exact observed timestamp;
- exact strike count;
- exact lowest/highest strike bounds;
- a reviewed non-empty coverage contract reference.

Completeness is never inferred from strike spacing.

## Completeness-bound metrics

`deriveCompleteOptionChainMetrics` is a pure, side-effect-free layer.

It adds:

- safe aggregate call OI;
- safe aggregate put OI;
- aggregate safe-integer overflow protection;
- completeness-bound PCR;
- completeness-bound Max Pain;
- deterministic lower-strike tie breaking for equal Max Pain payout;
- missing-OI and zero-OI fail-closed behavior.

Max Pain evaluates every returned strike as an expiry-settlement candidate and minimizes total option-holder intrinsic payout across calls and puts. It remains unavailable unless explicit complete-chain evidence and complete safe OI are present.

## Completeness-gated workspace projection

The generic `createOptionsWorkspaceFromFreshChain(...)` now treats freshness and completeness as separate facts.

A normal fresh chain can expose local values such as strikes, ATM selection and ATM IV, but it always keeps:

- `putCallRatio: null`;
- `maxPain: null`.

`createOptionsWorkspaceFromCompleteFreshChain(...)` is the only current projection that can expose PCR and Max Pain. It accepts the fresh permit plus `CompleteOptionChainEvidence`, re-binds the evidence to that exact observation through the metrics layer, and then projects the proven chain-wide values.

Evidence from another underlying, expiry, source observation, timestamp, strike count or strike bounds fails closed before chain-wide metrics reach the workspace.

This branch does not mount the complete projection into production because no approved provider currently has authority to assert complete-chain evidence.

## Verification in PR #141

`scripts/test-options-complete-chain-metrics.mjs` covers:

- evidence/observation binding;
- underlying/expiry/source/timestamp isolation;
- strike-count and strike-bound binding;
- safe call/put OI aggregation;
- completeness-bound PCR;
- deterministic Max Pain;
- lower-strike tie behavior;
- missing-OI fail-closed behavior;
- aggregate safe-integer overflow protection;
- zero-OI fail-closed behavior;
- source guards against provider/database/broker/timer/random side effects.

`scripts/test-options-complete-workspace.mjs` additionally covers:

- generic fresh chains cannot expose PCR/Max Pain;
- local ATM IV remains available without completeness;
- exact completeness evidence unlocks PCR/Max Pain only for that observation;
- mismatched evidence is rejected;
- missing OI remains fail closed even when coverage is complete.

Both tests are wired into the full CI chain next to the existing Option Chain regression suites.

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

1. Complete PR #141 full CI, production build/runtime smoke and Cloudflare preview health on the exact final head.
2. Fix any regression rather than bypassing a failed gate.
3. Merge PR #141 only if the final head is green.
4. Verify post-merge main CI and Cloudflare development deployment.
5. Continue the next independent Options hardening batch: carry reviewed completeness capability through the provider-neutral read boundary so a future approved adapter can return observation plus coverage evidence atomically, while generic/partial adapters remain unable to unlock PCR or Max Pain.
6. Keep issue #7, issue #16 and legal/broker blockers external and fail closed until they are genuinely resolved.
