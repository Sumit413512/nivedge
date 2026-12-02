# Kraken Futures Public Perpetual Context v0.1

Date: 2026-12-02
Status: Reviewed implementation contract
Scope: Public market data only
Private trading: Disabled

## Reviewed provider contract

NIVEDGE may read the public Kraken Futures ticker endpoint:

`GET https://futures.kraken.com/derivatives/api/v3/tickers`

Provider references reviewed on 2026-12-02:
- Kraken API Center — Futures Get tickers
- Kraken Support — API URLs (Derivatives), updated 2026-10-07
- Kraken Support — REST API request limits (Derivatives), updated 2026-11-02
- Kraken Support — Derivatives ticker symbols, updated 2026-11-16

The reviewed provider documentation states that the ticker response can expose market symbol, perpetual tag, pair, mark price, index price, bid/ask, 24h volume/change, open interest, current funding rate, predicted funding rate, suspended state and post-only state.

Public endpoints do not require a private API key. This approval does not extend to private account or order endpoints.

## NIVEDGE normalization

The adapter:
1. accepts only a successful JSON response with a parseable provider server time;
2. accepts only ticker rows tagged `perpetual`;
3. maps only reviewed NIVEDGE crypto assets (BTC, ETH, SOL, XRP against USD);
4. treats XBT:USD as BTCUSD for Kraken API compatibility;
5. prefers a `PF_` perpetual when more than one valid perpetual exists for the same pair, then exposes the exact venue symbol in the UI;
6. rejects malformed required numeric/boolean fields;
7. rejects a crossed bid/ask when both sides are present;
8. keeps funding values as provider-defined absolute rates instead of relabelling them as percentages;
9. returns an unavailable row when a selected public instrument is absent;
10. returns no fabricated fallback value on transport, content-type, size, JSON or provider-shape failure.

## Product boundary

The public perpetual surface is market context, not execution.

Not enabled:
- Kraken Futures API keys;
- private account reads;
- leverage or margin controls;
- liquidation estimates;
- order submission/edit/cancel;
- positions or fills;
- automated trading;
- spot-to-futures chart substitution.

A futures chart must use a separately reviewed futures venue mapping. The existing Kraken spot TradingView mapping must not be presented as a perpetual chart.

## Rehearsal boundary

When `NEXT_PUBLIC_APP_ENV=nivedge-product-rehearsal`, external Futures reads remain disabled. The browser/database rehearsal must therefore remain deterministic and must not depend on Kraken availability.
