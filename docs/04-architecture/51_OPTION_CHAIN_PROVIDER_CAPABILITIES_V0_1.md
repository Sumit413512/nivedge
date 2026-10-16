# Option Chain Provider Capabilities v0.1

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary product: Indian options traders  
Status: Versioned, reviewed capability metadata foundation; no market-data vendor activated.

## Purpose

The atomic Option Chain snapshot boundary can carry complete-chain evidence, but a transient provider response must not be able to authorize its own completeness claim.

This checkpoint introduces a separate, static, versioned capability contract. NIVEDGE configuration/review must explicitly authorize a provider adapter to assert complete strike coverage for specific Indian-options underlyings before returned completeness evidence can be accepted.

Freshness, observation validity, completeness evidence and provider capability are independent facts.

## Capability contract version

The supported capability contract is pinned to:

`nivedge-option-chain-provider-capabilities/v1`

Unknown versions fail closed.

The supported complete-chain evidence semantics are pinned to:

`nivedge-complete-option-chain-evidence/v1`

Unknown evidence contract versions fail closed.

Version pinning prevents a future adapter or configuration change from silently changing the meaning of complete coverage while older application code continues to trust it.

## Reviewed provider metadata

`ReviewedOptionChainProviderCapabilities` contains:

- exact capability contract version;
- non-empty provider reference;
- non-empty review reference;
- explicit coverage capability.

The review reference is provenance for the NIVEDGE integration decision. It is not generated from a market-data response.

## Coverage modes

Two coverage modes exist.

### `partial_or_unknown`

The adapter has no reviewed authority to assert a complete tradable strike set.

It may still return valid, fresh Option Chain observations. Those observations can power strike rows and local metrics such as ATM IV, but they cannot unlock PCR or Max Pain.

### `complete_evidence`

The reviewed capability explicitly pins:

- the complete-evidence contract version;
- one reviewed `coverageReference`;
- one or more supported Indian-options underlyings.

An evidence object is allowed only when:

- reviewed capability metadata is supplied separately from the provider response;
- the capability mode is `complete_evidence`;
- the observation underlying is inside the reviewed capability scope;
- evidence `coverageReference` exactly matches the reviewed capability reference;
- the evidence then independently passes exact observation binding.

## Response self-authorization is forbidden

`readFreshOptionChainSnapshot(...)` accepts reviewed capability metadata as a separate optional argument.

When the argument is omitted, the safe default is unreviewed/partial capability. A provider may still return a valid snapshot with `completenessEvidence: null`.

If a provider response includes completeness evidence but no reviewed capability metadata is supplied, the read fails closed.

This prevents an adapter response from upgrading itself to complete coverage merely by including a correctly shaped evidence object.

## Underlying scope

Complete-coverage capability is scoped to an explicit non-empty set drawn from the current Indian Options contract:

- NIFTY;
- BANKNIFTY;
- FINNIFTY.

Unsupported or duplicate underlyings are rejected.

A provider may be reviewed for complete NIFTY coverage while still returning partial BANKNIFTY data. The capability cannot be reused across an unreviewed underlying.

## Fresh-result provenance

A fresh atomic snapshot result now carries normalized `providerCapabilities` in addition to the fresh permit and nullable completeness evidence.

- `providerCapabilities: null` means no reviewed capability metadata was supplied;
- complete evidence can never coexist with `providerCapabilities: null`;
- the workspace projection still relies on validated completeness evidence and remains unchanged in its fail-closed behavior.

Stale/future results do not carry completeness into the fresh workspace projection.

## Compatibility

The original simple `OptionChainProvider` / `readFreshOptionChain(...)` path remains unchanged and cannot assert complete coverage.

The atomic `readFreshOptionChainSnapshot(...)` call remains compatible for partial/unknown providers because the new capability parameter defaults to `null`.

Only callers that want complete-chain evidence must now provide separately reviewed capability metadata.

## Production boundary

Production `readOptionsWorkspace()` remains disconnected.

This checkpoint does not:

- choose a market-data vendor;
- verify vendor licensing or redistribution rights;
- activate HTTP/SDK transport;
- load market-data credentials;
- add retries or polling;
- write to Supabase/database;
- submit broker orders;
- enable live trading;
- access PlaceAI resources.

Issue #7 still gates any actual market-data integration and issue #16 still blocks NIVEDGE persistence/Auth until a dedicated NIVEDGE-only Supabase project exists.

## Verification

`scripts/test-options-provider-capabilities.mjs` verifies:

- capability contract version pinning;
- evidence contract version pinning;
- provider/review provenance requirements;
- explicit partial/unknown mode;
- complete-coverage underlying scope;
- duplicate/unsupported underlying rejection;
- exact coverage-reference matching;
- no-capability rejection for complete evidence;
- partial-capability rejection for complete evidence;
- unknown capability modes failing closed.

`scripts/test-options-provider-coverage.mjs` additionally verifies the integrated read path:

- partial snapshots remain valid with no capability metadata;
- complete snapshots require separately supplied reviewed capability metadata;
- fresh results preserve normalized provider capability provenance;
- stale complete snapshots still suppress evidence from the fresh workspace path;
- exact observation/evidence binding remains enforced after capability authorization.

Both regressions are wired into full NIVEDGE CI.
