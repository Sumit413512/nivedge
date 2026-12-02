# ECB / Frankfurter Forex Reference Contract v0.1

Date: 2026-12-02
Status: Reviewed public-data contract
Scope: Informational FX reference analysis only
Execution: Disabled

## Reviewed public sources

NIVEDGE's Forex workspace consumes the existing Frankfurter v2 API pinned to the ECB provider:

`GET https://api.frankfurter.dev/v2/rates?base=EUR&quotes=...&providers=ECB`

Provider references reviewed on 2026-12-02:
- ECB — Euro foreign exchange reference rates
  - https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html
- ECB — Framework for the euro foreign exchange reference rates (23 June 2026)
  - https://www.ecb.europa.eu/stats/pdf/exchange/Frameworkfortheeuroforeignexchangereferencerates.en.pdf
- Frankfurter — European Central Bank provider
  - https://frankfurter.dev/providers/ecb/
- Frankfurter — v2 API
  - https://frankfurter.dev/

## Provider meaning

The ECB states that its euro foreign exchange reference rates are published for information purposes and that use for transaction purposes is strongly discouraged.

The ECB reference process normally reflects market conditions around its daily concertation and the rates are usually published around 16:00 CET on working days, except TARGET closing days.

Frankfurter exposes official-source reference rates and allows requests to be pinned to the ECB provider. It does not turn the ECB reference into an executable broker quote.

## NIVEDGE pair derivation

The Forex pair workspace may derive a cross only when the required EUR-base ECB rows share the same publication date.

Examples:
- EUR/USD = USD units per EUR.
- USD/INR = INR per EUR divided by USD per EUR.
- GBP/USD = USD per EUR divided by GBP per EUR.

Rules:
1. no cross may combine different ECB publication dates;
2. missing rows make the pair unavailable;
3. stale rows are already rejected by the base FX adapter;
4. the derived cross is labelled as a daily reference, never as bid, ask, last traded price or executable mid;
5. no synthetic fallback is created.

## Pip planning

The pair catalogue defines a planning pip convention:
- 0.0001 quote-currency units for non-JPY pairs;
- 0.01 quote-currency units for JPY pairs.

This is a paper-planning convention only.

For Indian exchange currency derivatives, contract-specific tick sizes, lot sizes, market sessions and margin rules remain unavailable until a reviewed exchange/broker contract supplies them. The Forex reference workspace must not present an OTC-style planning pip as an NSE/BSE futures tick.

## Paper risk planner

The client-side planner accepts:
- units of base currency;
- stop distance in pips;
- target distance in pips;
- user-entered estimated spread in pips.

It calculates:
- pip value in quote currency;
- estimated spread friction;
- stop risk after spread;
- target reward after spread;
- reward/risk ratio.

The planner does not:
- fetch market data;
- infer a live spread;
- infer slippage;
- infer leverage or margin;
- create an order, position or fill;
- connect to a broker.

## Session and event boundary

The workspace may explain the reference publication timing, but it must not claim:
- that a broker is currently open;
- that a specific regional FX session is active;
- that liquidity is available;
- that an economic event calendar is live.

Those claims require separately reviewed provider contracts.

## Rehearsal boundary

When `NEXT_PUBLIC_APP_ENV=nivedge-product-rehearsal`, external FX reads remain disabled. The Forex browser rehearsal must still load, show the unavailable reference state, calculate user-entered pip risk, fit desktop/mobile viewports and avoid invented market values.
