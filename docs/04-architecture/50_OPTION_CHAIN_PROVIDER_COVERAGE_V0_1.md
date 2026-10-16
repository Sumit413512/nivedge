# Option Chain Provider Coverage v0.1

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary product: Indian options traders  
Status: Provider-neutral atomic observation/coverage boundary; no live vendor mounted.

## Purpose

A future approved market-data adapter must be able to return an Option Chain observation and, when the provider contract genuinely supports it, completeness evidence for that exact observation in one atomic read.

Freshness and completeness are separate facts. A fresh snapshot can legitimately have unknown or partial strike coverage. NIVEDGE must never manufacture completeness merely because all returned rows contain OI or appear visually contiguous.

## Provider-neutral snapshot contract

`OptionChainProviderSnapshot` contains:

- `observation` — the canonical provider-neutral Option Chain observation;
- `completenessEvidence` — either exact `CompleteOptionChainEvidence` or `null`.

`null` means partial or unknown coverage and is a valid first-class result.

`OptionChainSnapshotProvider` exposes exactly one injected read:

`readOptionChainSnapshot(request)`

No vendor SDK, HTTP client, credential lookup, retry loop, polling, database or broker behavior exists in this contract.

## Atomic read boundary

`readFreshOptionChainSnapshot(...)`:

1. validates and normalizes the requested underlying/expiry;
2. calls the injected provider exactly once;
3. rejects a returned underlying or concrete expiry that differs from the request;
4. validates the observation and shared market-data freshness policy;
5. when completeness evidence is present, re-binds it to the normalized observation from the same read;
6. returns explicit `fresh`, `stale`, `future` or `unavailable` state.

A fresh result carries:

- the existing `FreshOptionChainPermit`;
- normalized `completenessEvidence`, or `null`.

Stale/future results do not carry completeness into the fresh workspace path. Evidence is still validated when supplied so malformed provider output is not silently accepted.

## Workspace selection

`createOptionsWorkspaceFromFreshSnapshot(...)` accepts only the fresh snapshot result.

- if `completenessEvidence` is `null`, it selects the generic fresh-chain projection and PCR/Max Pain remain unavailable;
- if exact evidence is present, it selects the completeness-gated projection and only then can PCR/Max Pain be derived;
- ATM IV remains a local ATM-row metric and does not imply full-chain coverage.

This prevents a partial provider adapter from unlocking chain-wide metrics through caller-side guesswork.

## Compatibility

The existing simpler `OptionChainProvider` / `readFreshOptionChain(...)` boundary remains available. It returns only a fresh observation permit and therefore cannot claim completeness by itself.

The new snapshot boundary is additive and is intended for a future reviewed adapter whose provider semantics can distinguish complete from partial strike coverage.

## Production boundary

Production `readOptionsWorkspace()` remains disconnected.

Issue #7 must still resolve an approved/licensed market-data source, display/redistribution rights and reviewed adapter semantics before any provider is mounted.

Issue #16 remains unrelated but blocking for NIVEDGE persistence/Auth and must not be bypassed with the PlaceAI Supabase project.

## Verification

`scripts/test-options-provider-coverage.mjs` verifies:

- one provider call per read;
- exact normalized request delivery;
- partial/unknown coverage remains `null`;
- partial fresh snapshots keep PCR/Max Pain unavailable;
- complete fresh snapshots unlock only completeness-gated metrics;
- nearest-expiry `null` requests can return a concrete expiry;
- stale results suppress completeness from the fresh projection;
- unavailable provider state;
- mismatched completeness evidence rejection;
- underlying and exact-expiry isolation;
- source guards against vendor transport, persistence, broker execution, timers and randomness.
