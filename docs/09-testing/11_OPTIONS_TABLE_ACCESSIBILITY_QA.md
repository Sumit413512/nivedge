# Options table accessibility QA

Requirement: [Product test strategy, accessibility/responsive](07_PRODUCT_TEST_STRATEGY_V0_1.md#7-accessibilityresponsive).

## Baseline

The visual Calls/Puts legend is `aria-hidden`. Column headers repeat OI, IV, Delta, Volume and LTP without exposing which side they describe, and the table has no accessible name. This can make table navigation ambiguous for assistive technology even when the chain has no rows.

## Verification

1. Open `/options` at 390 by 844 and 1440 by 900.
2. Inspect the rendered table's accessible name: `NIFTY option chain` initially.
3. Inspect all 15 native column headers. Expect these names in order:
   - Calls open interest; Calls change in open interest; Calls volume; Calls implied volatility; Calls delta; Calls bid; Calls last traded price.
   - Strike price.
   - Puts last traded price; Puts ask; Puts delta; Puts implied volatility; Puts volume; Puts change in open interest; Puts open interest.
4. Confirm each header retains `scope="col"` and visible abbreviations. Inspect the accessibility tree as well as rendered attributes. DOM checks alone do not substitute for a full assistive-technology walkthrough.
5. Activate BANKNIFTY, FINNIFTY and NIFTY with the keyboard. The table name must follow the selected underlying. Selection and disconnected metrics must behave as before.
6. Check no page horizontal overflow at either size; the wide chain retains its own scrolling container. Save screenshots and check the browser warning/error log.
7. Run existing Options regressions, TypeScript and the full CI checks; inspect the preview health before merge review.

The live feed remains disconnected. This batch does not test populated provider data or claim a full screen-reader/device certification.

## Keyboard access to the wide table

The 1180px chain overflows the phone viewport. The inspected browser automatically focuses the scrolling container even without `tabindex`, but that behavior is not universal. [MDN's overflow accessibility guidance](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow#accessibility) recommends explicit `tabindex="0"`, a region role and an accessible name for keyboard scrolling and context.

- At 390 by 844, Tab from the Broker Manage link must focus the named Option Chain table region.
- Verify `role="region"`, `tabindex="0"` and its accessible name in the rendered page. Keep the native table and all 15 named column headers inside it.
- The existing global focus outline must be visible inside the scrolling container, without clipping against the panel's overflow boundary.
- While focused, ArrowRight must increase the container's horizontal scroll position; ArrowLeft must decrease it. The page itself must not overflow horizontally.
- Tab must leave the region for Open Paper Trade; Shift+Tab must return to the region, then to Manage. Do not trap focus or add custom arrow-key handlers.
- At 1440 by 900, the region must remain a named keyboard stop even when the table fits. Confirm no unnecessary horizontal scrolling or page overflow.
- Repeat under each underlying; selection and disconnected-data behavior must remain unchanged. Save mobile and desktop focus screenshots and inspect the warning/error log.

This hardens browser compatibility; the baseline browser's automatic scrolling-container focus was already working. Verification in this environment does not claim a Safari or full screen-reader test.
