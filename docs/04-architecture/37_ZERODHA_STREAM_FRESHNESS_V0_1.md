# Zerodha stream freshness watchdog v0.1

Reviewed: 2026-12-01. Scope: NIVEDGE Development read-only Zerodha live market stream.

## Goal

A WebSocket transport being open is not enough to call broker market data live. NIVEDGE now treats provider activity as a separate health signal and fails closed when Zerodha stops delivering WebSocket traffic.

## Server behavior

The Supabase broker relay records activity on every Zerodha WebSocket message, including the provider heartbeat frame. Once the provider socket is open, a bounded watchdog checks activity every 5 seconds. If no provider message arrives for 25 seconds, the browser receives an explicit degraded status and both sides of the relay are closed.

The watchdog is cleared when the relay lifetime finishes so closed streams do not leave timers behind. There is still no automatic reconnect: restarting a broker stream remains an explicit user action after the existing fresh-TOTP and connection checks.

## Client freshness telemetry

The development broker workspace records the relay timestamp, browser receipt time and exchange timestamp from each accepted market tick. It shows:

- age of the most recently received broker tick;
- relay-to-browser delivery time;
- exchange-to-browser age when the provider supplies an exchange timestamp.

These values are observational only. They are never used to fabricate quotes and they do not enable any execution path.

## Execution boundary

This change is read-only resilience work. Provider credentials remain server-only, order postbacks are not relayed, portfolio or quote responses remain non-persistent, and live order submission remains disabled.
