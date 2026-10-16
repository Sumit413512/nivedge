# NIVEDGE Current Working Checkpoint

Date: 2026-10-06  
Gate: 4 — Development Foundation  
Primary focus: Indian Option Chain data foundation  
Project separation: NIVEDGE only; PlaceAI resources are forbidden.

## Latest merged baseline

- Main includes the India-first trader/Options UX and the full current Paper Trading foundation.
- Paper Trading now includes domain lifecycle, retry-safe repository/CAS, application service, market-data freshness, entry/exit fill policies and single-read evaluators, non-applying open/close proposals, friction/accounting, immutable setup snapshots, journal persistence/read models, portfolio/detail/list projections and verified owner scope.
- PR #135 is merged as `0c5e6ac9086b06a8ca1f4c8d95bc461d742e005f` and mounts `/paper-trades` plus `/paper-trades/[requestId]` behind a persistence-first fail-closed route runtime.
- Post-merge CI #427 and Cloudflare Development #69 passed for PR #135.
- The exact PR #135 build passed desktop/mobile Cloudflare browser QA across Paper Trades list/detail, Trader, Options and health.
- Stable production Cloudflare deployment health passed; the later stable browser automation attempt itself hit its browser-tool cost limit, so no false browser-pass claim is recorded for that separate attempt.

## Persistence isolation blocker

Issue #16 remains production-blocking for durable NIVEDGE Auth/database work.

A live read-only Supabase audit on 2026-10-06 confirmed that the connected account exposes only project ref `cnpsvfpcxbrygynihlxs`, and its migration history contains PlaceAI-specific migrations and application work.

Therefore:

- do not apply NIVEDGE M001 or any NIVEDGE DDL to that project;
- do not modify/delete PlaceAI data;
- do not point NIVEDGE runtime/Auth/persistence at that project;
- keep Paper Trades production routes at `persistence_unavailable / environment_unverified` until a dedicated NIVEDGE-only project is selected or created and safely rehearsed.

No database mutation was made during the audit.

## Current branch

`feature/options-chain-data-foundation`

This branch advances the primary Indian-options product without bypassing external issue #7 (licensed/approved market-data source).

## Option Chain data foundation

The branch adds a provider-neutral canonical data contract for:

- NIFTY
- BANKNIFTY
- FINNIFTY
- NSE / NFO
- exact expiry
- underlying price
- India VIX when supplied
- source identity and timestamps
- strike rows with call/put LTP, bid/ask, volume, OI, Change in OI, IV and Greeks

Validation fails closed on malformed dates, invalid prices, duplicate strikes, invalid bid/ask books, unsafe OI/volume, invalid delta, non-finite Greeks and timestamp chronology errors.

## Freshness and provider boundary

- Option Chain reads reuse the existing NIVEDGE `MarketDataFreshnessPolicy` semantics.
- The provider-neutral reader performs exactly one injected read.
- Returned underlying must match the requested underlying.
- A requested concrete expiry requires an exact expiry match.
- Results are explicit `fresh`, `stale`, `future` or `unavailable`.
- No vendor HTTP client, credential, SDK, retry loop, polling, database or broker call is enabled.

## Workspace projection

An already-fresh Option Chain permit can be mapped into the existing India-first Options workspace.

- strikes are sorted ascending;
- ATM is deterministic, with lower strike winning an exact distance tie;
- days-to-expiry uses the India calendar;
- PCR is derived only when every row has both call and put OI;
- ATM IV is derived only when both ATM call and put IV exist;
- Max Pain remains unavailable until complete strike coverage can be proven.

Production `readOptionsWorkspace()` remains disconnected and continues to show no fabricated price/OI/IV/Greeks.

## Verification in this branch

`scripts/test-options-market-data.mjs` covers:

- canonical validation;
- signed Change in OI;
- single provider read;
- exact underlying/expiry binding;
- stale/future/unavailable states;
- deterministic ATM selection;
- PCR and ATM-IV derivation/fail-closed behavior;
- Max Pain remaining unavailable;
- malformed data rejection;
- production Options workspace remaining disconnected;
- source guards against provider/database/broker side effects.

CI runs the new behavior test in addition to the existing Options workspace regression and the full NIVEDGE verification chain.

## External production dependencies still unresolved

- Issue #16 — dedicated NIVEDGE Supabase/Auth project.
- Issue #7 — approved broker path and licensed/authorized market-data source with display/redistribution rights.
- Issue #6 — SEBI/legal operating-model sign-off.
- Issue #8 — protected main/ruleset availability under the repository plan.

These blockers must not be silently worked around in source code.

## Next execution for this branch

1. Run full CI, TypeScript, production build and runtime smoke.
2. Deploy Cloudflare PR preview.
3. Browser-QA `/options`, `/trader`, `/paper-trades` and `/healthz` on desktop/mobile.
4. Confirm production remains disconnected from unapproved market data and blocked persistence.
5. Merge only if clean.
6. Verify post-merge CI/Cloudflare deployment.
7. Continue the next independent Indian-options or paper-trading hardening batch without enabling blocked external integrations.
