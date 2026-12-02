# External Chart Low-Bandwidth Policy v0.1

Date: 2026-12-02
Status: Reviewed client loading boundary
Scope: TradingView advanced-chart module loading only

## Goal

Reduce unnecessary third-party network and JavaScript work without changing the
market-data truth boundary.

NIVEDGE embeds TradingView only for reviewed chart identities. The embedded chart
is context, not a NIVEDGE quote, fill or broker feed.

## Loading order

The shared chart component follows this precedence:

1. **Isolated product rehearsal**
   - External widgets stay blocked.
   - No user override is offered.
   - The external TradingView module is not loaded.

2. **Explicit user request**
   - Outside rehearsal, a user may explicitly request the chart.
   - This can override Data Saver and viewport deferral for the current component.

3. **Browser Data Saver**
   - When `navigator.connection.saveData` is true, automatic external loading is
     paused.
   - NIVEDGE explains the optional third-party network cost.
   - The user can choose **Load external chart**.

4. **Near-viewport loading**
   - Without Data Saver, the chart waits until its host is within a 320px
     IntersectionObserver preload margin.
   - Browsers without IntersectionObserver fall back to loading normally.

## Race prevention

The component does not allow near-viewport loading until the client bandwidth
preference has been read. This prevents a fast intersection callback from
starting the third-party module before Data Saver state is known.

## Persistence

The explicit load choice is intentionally not written to localStorage,
sessionStorage, cookies or an account preference.

This keeps the decision scoped to the current component/page and avoids silently
turning a one-time network choice into durable consent.

## Failure behavior

If TradingView's module fails:
- NIVEDGE shows an unavailable state;
- NIVEDGE does not invent chart data;
- NIVEDGE does not copy embedded values into NIVEDGE quote, P&L or fill fields.

## Accessibility

The Data Saver opt-in:
- is a normal keyboard-reachable button;
- has visible focus treatment;
- keeps a practical touch target;
- provides text explaining why the chart was deferred.

## Verification

The release gate requires:
- pure policy tests for rehearsal/Data Saver/viewport/user-action precedence;
- source checks proving module invocation remains behind the load decision;
- browser rehearsal proving isolated mode cannot expose an override;
- existing TradingView symbol/mapping tests;
- full typecheck/build;
- existing CI, Cloudflare Preview and browser rehearsal gates.
