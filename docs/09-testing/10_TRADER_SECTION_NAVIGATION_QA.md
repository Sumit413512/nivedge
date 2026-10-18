# Trader Section Navigation — Accessibility Regression

Requirement: [Accessibility Requirements — structure/navigation and motion](../03-requirements/05_ACCESSIBILITY_REQUIREMENTS_V0_1.md).

## Observed baseline

On deployed main `4b637cd35f9353f0098c971c7e843b4c99a06c0c`, at a 390 by 844 mobile viewport:

1. Open `/trader` and activate the Paper Trade quick action.
2. The paper form scrolls into view, but keyboard focus stays on the Paper Trade button in the action bar.
3. Press Tab. Focus moves to the next Paper positions button in that bar and the page scrolls back upward, away from the paper form.

The existing scroll helper also always requests smooth scrolling, despite the product's reduced-motion requirement.

## Repair scope

The five existing section targets use `tabIndex={-1}`. Section navigation focuses the named section with `preventScroll`, then performs the existing section scroll. The scroll behavior uses the current reduced-motion preference. This adds no positive tab index, automatic focus on page load, market data, persistence or execution behavior.

## Exact-preview acceptance procedure

- Verify the final PR head's full CI, build/runtime smoke, Cloudflare Worker build, preview deployment and health.
- At desktop 1440 by 900 and mobile 390 by 844, activate Trade Ideas, Watchlist, Setup details, Paper Trade, Paper positions and Journal / Timeline.
- Confirm the active element is the corresponding named section: `setups`, `setup-details`, `paper-trade`, `paper-positions` or `journal`.
- Continue with Tab from the paper section. Focus must advance in the destination's document order rather than return to the action bar.
- Confirm named sections retain `tabIndex=-1` and the existing global keyboard-focus styling; they must not add extra stops to ordinary sequential navigation.
- Confirm no primary-page horizontal overflow at the checked widths.
- Confirm unavailable prices, disabled paper-plan inputs without a real setup, simulation labels and the storage-blocked Paper Trades state remain intact.
- Check the browser error/warning log after the exercised navigation.
- Inspect the reduced-motion branch against the existing CSS rule. If the browser tooling cannot emulate a changed motion preference, record that limit; do not claim an emulated reduced-motion walkthrough.

Record final preview evidence in the PR description. A passing development preview does not resolve production backend, market-data, broker or legal acceptance blockers.
