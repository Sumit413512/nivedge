# Live Crypto Stream Low-Bandwidth Policy v0.1

Date: 2026-12-06
Status: Reviewed Stage 14 client-network boundary
Scope: NIVEDGE public crypto spot WebSocket client only

## Goal

NIVEDGE already defers optional TradingView modules when the browser reports Data Saver. The public crypto spot page still opened a continuous NIVEDGE WebSocket automatically whenever streaming was enabled.

This slice makes continuous live streaming respect the same low-bandwidth intent without changing market-data truth or the shared server-side Kraken stream.

## Connection precedence

The client follows one explicit connection policy:

1. **Product/environment disable**
   - isolated product rehearsal remains absolute;
   - no user override is available.

2. **Network preference not known yet**
   - no WebSocket opens while the client is still reading the browser preference.

3. **Explicit user request**
   - outside an environment disable, the user may choose **Start live stream** for the exact selected symbol.

4. **Browser Data Saver**
   - automatic continuous streaming is paused;
   - the server-rendered REST snapshot remains visible.

5. **Normal browser mode**
   - the client opens the existing same-origin NIVEDGE market-stream WebSocket.

## Runtime Data Saver changes

Where the browser exposes a connection change event, the component re-reads Data Saver.

If Data Saver becomes active while streaming and the current symbol has no explicit override:
- the current WebSocket effect is cleaned up;
- any reconnect timer is canceled;
- the REST snapshot remains;
- the UI changes to a paused state.

If Data Saver is turned off, the stream may connect again automatically.

## Exact-symbol override

The override is bound to the selected symbol rather than a global boolean.

A user who explicitly starts BTCUSD while Data Saver is on does **not** automatically authorize a live ETHUSD stream after switching symbols.

The override is not stored in localStorage, sessionStorage, cookies or an account preference.

## Server boundary

This change does not alter:
- Kraken upstream connection sharing;
- Durable Object client limits;
- CRC32 order-book verification;
- stale-stream handling;
- provider retry behavior;
- market-data rights;
- private broker data;
- live execution.

It only controls whether this browser opens the existing NIVEDGE same-origin public stream.

## Accessibility

The Data Saver state:
- explains that the REST snapshot remains available;
- exposes a normal keyboard-reachable **Start live stream** button;
- retains visible focus;
- uses a practical 42px minimum target.

## Verification

Acceptance requires:
- pure policy tests for disabled / checking / Data Saver / explicit-user / normal precedence;
- shared browser Data Saver reader tests;
- source proof that WebSocket creation remains behind the connection decision;
- exact-symbol override source proof;
- no persistent override storage;
- isolated product rehearsal proves no live-stream override is exposed;
- existing market-stream CRC32/security tests remain green;
- full typecheck/build/CI/Cloudflare/browser regression.
