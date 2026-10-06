# Indian Option Chain Data Foundation v0.1

Date: 2026-10-06  
Gate: 4 — Development Foundation  
Primary product: Indian options traders  
Status: Provider-neutral contract and normalization only; no licensed vendor adapter is activated.

## Purpose

NIVEDGE already has an India-first Option Chain UI, but production intentionally shows unavailable values because no licensed/approved market-data source has been selected under issue #7.

This checkpoint builds the safe data boundary required before any vendor can be mounted.

## Canonical observation

`OptionChainObservation` represents one provider-neutral snapshot for:

- NIFTY
- BANKNIFTY
- FINNIFTY
- exchange `NSE`
- segment `NFO`
- one exact expiry
- underlying price
- optional India VIX
- source reference + display label
- observed/received timestamps
- strike rows with call/put values

Each leg can carry:

- LTP
- bid / ask
- volume
- open interest
- change in open interest
- implied volatility
- delta
- gamma
- theta
- vega

## Validation

The canonical boundary rejects malformed provider data before it can reach the UI:

- unsupported underlying
- non-NSE/NFO observations
- invalid expiry calendar dates
- non-positive underlying/strike/price values
- negative volume or open interest
- unsafe integer OI/volume values
- invalid bid > ask books
- delta outside `[-1, 1]`
- non-finite Greeks
- duplicate strikes
- received timestamp earlier than observed timestamp

Signed Change in OI is allowed because OI may legitimately rise or fall.

## Freshness

Option Chain freshness uses the existing NIVEDGE `MarketDataFreshnessPolicy` contract:

- maximum age
- maximum future-clock skew
- explicit policy reference

Result states are:

- `fresh`
- `stale`
- `future`
- `unavailable` at the provider-reader layer

A stale or future chain cannot be treated as connected/fresh data.

## Provider boundary

`OptionChainProvider` is intentionally interface-only.

`readFreshOptionChain`:

1. normalizes the NIFTY/BANKNIFTY/FINNIFTY request;
2. performs exactly one injected provider read;
3. rejects underlying drift;
4. rejects exact-expiry drift when an expiry was requested;
5. validates the returned observation;
6. applies freshness rules;
7. returns fresh/stale/future/unavailable explicitly.

No HTTP client, vendor SDK, credential, retry loop, timer, database or broker call is implemented.

`expiry: null` explicitly means that a future reviewed adapter may supply its nearest supported expiry. A concrete expiry requires an exact match.

## Workspace projection

`createOptionsWorkspaceFromFreshChain` maps an already-fresh permit into the existing Options UI model.

It deterministically:

- sorts strikes ascending at the canonical boundary;
- identifies one ATM strike by nearest distance to underlying price;
- breaks an exact ATM tie toward the lower strike;
- calculates days to expiry using the India calendar (`Asia/Kolkata`);
- exposes the source label and observed timestamp.

### PCR

PCR is derived only when every returned strike has both call and put OI and total call OI is greater than zero.

If any required OI is missing, PCR remains unavailable.

### ATM IV

ATM IV is the mean of ATM call and put IV only when both are present.

If either side is missing, ATM IV remains unavailable.

### Max Pain

Max Pain remains deliberately unavailable in v0.1.

The current provider-neutral observation does not yet prove that the returned strike set is the complete tradable chain. NIVEDGE will not calculate a confident-looking Max Pain value from a potentially partial chain.

## Production safety

`readOptionsWorkspace()` remains disconnected in production:

- `marketDataConnected: false`
- no price
- no expiry
- no strikes
- no OI/IV/Greeks
- no fake PCR/Max Pain/ATM IV

A concrete provider cannot be mounted until issue #7 resolves the licensed/authorized market-data source and its redistribution/display rights.

## External boundaries

This checkpoint does not resolve or bypass:

- issue #7 market-data licensing/provider approval;
- issue #16 dedicated NIVEDGE Supabase isolation;
- issue #6 SEBI/legal operating model;
- broker credentials or live execution.

No PlaceAI resource is referenced or modified.

## Verification

`scripts/test-options-market-data.mjs` covers:

- canonical strike sorting;
- signed Change in OI;
- fresh/stale/future/unavailable states;
- exactly one provider read;
- exact underlying/expiry binding;
- duplicate strike rejection;
- bid/ask rejection;
- delta validation;
- negative OI rejection;
- invalid expiry rejection;
- timestamp chronology;
- deterministic ATM selection;
- complete-input PCR derivation;
- fail-closed PCR/ATM IV on missing values;
- Max Pain remaining unavailable;
- expired-chain projection rejection;
- production route remaining disconnected;
- no provider/database/broker side effects in the foundation modules.
