# Complete Option Chain Metrics v0.1

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary product: Indian options traders  
Status: Completeness-evidence, chain-metrics and completeness-gated workspace projection foundation; not connected to production market data.

## Purpose

The provider-neutral Option Chain foundation intentionally allows an adapter to return a valid but partial strike set. That is sufficient for local row presentation and ATM-derived values, but chain-wide metrics such as PCR and Max Pain must not be presented as authoritative unless NIVEDGE can prove that the observation represents the complete tradable strike set for the exact underlying and expiry.

This checkpoint adds that proof boundary and makes the workspace fail closed by default without activating a vendor, broker, database or live-trading path.

## Completeness evidence

`CompleteOptionChainEvidence` is a separate contract from `OptionChainObservation`.

A future reviewed provider adapter must supply explicit evidence with:

- `completeness: complete`;
- a non-empty completeness/coverage contract reference;
- exact underlying;
- exact expiry;
- exact source observation reference;
- exact observed timestamp;
- exact strike count;
- exact lowest and highest strike bounds.

The evidence is re-bound against the fully validated and normalized observation before any chain-wide metric can be derived.

NIVEDGE does **not** infer completeness merely because strikes look contiguous. Completeness must come from reviewed provider semantics and must be tied to the exact observation used for the metric.

## Safe OI aggregation

All individual open-interest values remain subject to the canonical non-negative safe-integer validation.

The complete-chain metrics layer additionally fails closed when aggregate call or put OI would exceed JavaScript safe-integer precision. It does not silently round large totals.

If any call or put OI is missing, chain-wide OI totals, PCR and Max Pain remain unavailable.

## Put/Call Ratio

PCR is derived as:

`total put OI / total call OI`

only when:

- explicit completeness evidence is valid;
- every strike has call and put OI;
- aggregate OI remains numerically safe;
- total call OI is greater than zero.

Otherwise PCR is unavailable.

## Max Pain

Max Pain is derived only after the same complete-chain evidence and OI checks.

For each returned strike as a candidate expiry settlement price, NIVEDGE calculates total option-holder intrinsic payout:

- call payout: `call OI × max(0, settlement - strike)`;
- put payout: `put OI × max(0, strike - settlement)`.

The strike with the minimum total payout is selected.

If two strikes have exactly the same total payout, the lower strike wins deterministically.

If total OI is zero, Max Pain remains unavailable instead of returning an arbitrary strike.

## Workspace projection boundary

`createOptionsWorkspaceFromFreshChain(...)` accepts a normal fresh provider-neutral permit. A normal fresh permit proves freshness and identity, but it does **not** prove complete strike coverage.

Therefore the generic workspace projection always keeps:

- `putCallRatio: null`;
- `maxPain: null`.

This is true even when every returned row happens to contain OI. A partial chain must never gain authoritative chain-wide metrics merely because its available rows look complete internally.

ATM IV remains available when both ATM call and put IV are present because that metric depends only on the selected ATM row and not on full-chain coverage.

`createOptionsWorkspaceFromCompleteFreshChain(...)` is the only current workspace projection that can expose PCR and Max Pain. It accepts the same fresh permit plus `CompleteOptionChainEvidence`, re-binds that evidence to the exact observation through `deriveCompleteOptionChainMetrics(...)`, and then projects only the proven chain-wide values.

Evidence from a different source observation, timestamp, underlying, expiry, strike count or strike bounds fails closed before PCR or Max Pain reaches the workspace model.

## Isolation and side effects

The complete-chain metrics and workspace projection layers are pure.

They perform no:

- provider HTTP;
- vendor SDK call;
- credential access;
- Supabase/database operation;
- broker submission;
- live trading;
- timer/polling/retry loop;
- random ID generation;
- PlaceAI resource access.

## Production boundary

This checkpoint does not connect the production Options route to market data.

`readOptionsWorkspace()` remains disconnected until issue #7 resolves an approved/licensed market-data source and reviewed provider adapter.

The complete-chain projection is available as a reviewed internal boundary, but it is not automatically mounted into production because no provider is currently authorized to assert completeness.

## Verification

`scripts/test-options-complete-chain-metrics.mjs` verifies:

- exact evidence/observation binding;
- source/timestamp/underlying/expiry isolation;
- strike-count and strike-bound binding;
- safe aggregate call/put OI;
- complete-chain PCR;
- deterministic Max Pain;
- lower-strike tie breaking;
- missing-OI fail-closed behavior;
- aggregate safe-integer overflow protection;
- zero-OI fail-closed behavior;
- pure/no-external-side-effect source guards.

`scripts/test-options-complete-workspace.mjs` verifies:

- generic fresh-chain projection keeps PCR and Max Pain unavailable;
- local ATM IV remains available without chain completeness;
- exact completeness evidence unlocks PCR and Max Pain for the same observation;
- mismatched observation evidence is rejected;
- missing OI remains fail-closed even when completeness itself is valid.

The tests are wired into the full NIVEDGE CI workflow next to the existing Option Chain market-data regression suites.
