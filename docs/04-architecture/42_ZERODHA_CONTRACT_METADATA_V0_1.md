# Zerodha contract metadata v0.1

Reviewed: 2026-12-01. Scope: private NIVEDGE broker workspace, Zerodha Kite Connect v3.

## Goal

NIVEDGE must not infer derivative lot size, tick size, expiry, strike, segment or instrument type from a trading symbol.

This change adds an explicit read-only contract-inspection path backed by Zerodha's official instruments master. It is a prerequisite for later derivative paper-risk calculations; it does not enable those calculations or live execution by itself.

## Provider source

The broker Edge Function requests the exchange-scoped Kite instruments master for the validated exchange in the selected `exchange:symbol` identity.

The master is parsed as the provider's documented CSV schema:

- instrument token;
- exchange token;
- trading symbol;
- name;
- last price field;
- expiry;
- strike;
- tick size;
- lot size;
- instrument type;
- segment;
- exchange.

The daily-master `last_price` field is validated but deliberately not exposed as current market data. Real-time quote/depth and WebSocket data remain separate sources.

## Exact-match and parsing boundary

The parser:

- requires the exact reviewed header;
- accepts quoted CSV fields and escaped quotes;
- validates the requested exchange and trading symbol;
- rejects duplicate exact matches;
- rejects malformed rows or invalid contract values;
- requires CE/PE contracts to contain a positive strike and expiry;
- requires FUT contracts to contain an expiry;
- normalizes a zero non-option strike to no strike.

The response is cross-checked in the web layer against the current full-quote instrument token. A quote/master mismatch hides the metadata rather than showing an ambiguous specification.

## Request and cache boundary

Contract inspection requires:

- a connected Zerodha read-only account;
- a fresh AAL2/TOTP proof;
- an explicit quote-workbench request;
- the existing encrypted, server-only broker credential;
- re-verification of the provider account before the instrument-master request.

The provider response is bounded to 24 MiB. Only exchange-specific masters are requested.

A maximum of two exchange masters can be retained in Edge-isolate memory. Each entry expires at the next 08:35 Asia/Kolkata refresh boundary. This cache is an optimization only: it is ephemeral, process-local and not account persistence.

## UI provenance

The private broker workbench displays:

- trading symbol and provider name;
- exchange and segment;
- instrument type;
- expiry;
- strike;
- lot size;
- tick size;
- instrument token;
- provider retrieval and refresh-boundary timestamps.

Portfolio rows gain a Contract action that opens the same quote workbench and requests the exact specification without forcing an extra portfolio refresh.

## Execution boundary

Contract metadata is not:

- broker margin;
- futures or options notional;
- delta exposure;
- a recommendation;
- a fill;
- permission to submit, modify or cancel an order.

Live broker order submission remains disabled.
