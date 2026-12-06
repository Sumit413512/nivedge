# Global Market Symbol Search v0.1

Date: 2026-12-06
Status: Reviewed Stage 14 navigation/search slice

## Goal

Make NIVEDGE's existing global **Find** dialog useful for fast instrument navigation without turning it into a provider-backed symbol master or implying unsupported market coverage.

## Searchable instrument scope

The first global symbol-search catalog contains only reviewed product identities already owned by NIVEDGE:

- Indian index underlyings: NIFTY, BANKNIFTY and FINNIFTY;
- supported Kraken spot assets: BTCUSD, ETHUSD, SOLUSD and XRPUSD;
- the existing reviewed FX pair catalog.

Cash equities are intentionally **not** suggested globally. The Equity Swing workspace can validate a user-entered NSE/BSE symbol for external chart context, but NIVEDGE does not yet own an authoritative cash-equity symbol directory. Search must not manufacture one.

## Navigation behavior

Search results route to existing product surfaces only:

- Indian indices -> `/markets?symbol=...`;
- crypto -> `/markets/crypto?symbol=...`;
- FX -> `/markets/fx?pair=...`.

The command dialog performs no provider request, quote read, broker call, order action or database query.

## Ranking

Queries are normalized case-insensitively and ignore separators such as spaces and slashes.

Ranking is deterministic:

1. exact canonical symbol;
2. canonical-symbol prefix;
3. exact label/alias;
4. label/alias prefix;
5. contains match.

Results are capped at six by default and never exceed eight. Queries longer than 64 characters fail to an empty result set.

Examples:
- `bank nifty` -> BANKNIFTY;
- `btc` or `bitcoin` -> BTCUSD;
- `usd/inr` or `usdinr` -> USD/INR.

## Client-bundle boundary

The global header is a client component. It must not import provider/runtime modules merely to read static instrument metadata.

Crypto and FX catalog data therefore live in small transport-free catalog modules. Existing provider/reference modules re-export the same public catalog contracts for compatibility.

CI guards the catalog modules against fetch/AbortSignal/RequestInit/environment dependencies.

## Verification

Acceptance requires:

- pure search ranking and result-cap tests;
- catalog coverage parity for reviewed index/crypto/FX identities;
- explicit negative test proving `INFY` is not globally suggested;
- source proof that the global command imports only the client-safe search module;
- isolated product-browser verification of BANKNIFTY, USD/INR and BTC search;
- actual navigation from the command dialog to BTCUSD;
- full typecheck/build/CI/Cloudflare/browser regression.

This feature is navigation only. It does not expand licensed market-data coverage.
