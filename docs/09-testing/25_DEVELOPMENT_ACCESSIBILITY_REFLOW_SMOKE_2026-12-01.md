# Development Accessibility / Reflow Smoke — 2026-12-01

Status: implemented on the development branch; acceptance requires the isolated product/browser rehearsal to pass on the exact commit.

## Purpose

NIVEDGE already exercised keyboard interaction and 320/360/768/1024 responsive layouts, and the global stylesheet already honors `prefers-reduced-motion`. The product test strategy also calls for screen-reader naming and 200% zoom/reflow evidence.

This smoke adds executable development evidence without claiming full WCAG conformance, manual assistive-technology certification or production accessibility acceptance.

## Browser checks

The smoke runs against the same loopback Next.js application used by the isolated product rehearsal and uses the already-isolated Chromium/Playwright tooling.

### Chromium accessibility tree

Using Chrome DevTools Protocol `Accessibility.getFullAXTree`, the home page must expose:

- a `main` landmark;
- named `Primary navigation` and `Account` navigation landmarks;
- the main heading `Research globally. Plan with proof.`;
- the global command button `Find /`;
- the `Open Markets` link;
- the `NIVEDGE home` brand link.

For the home page and core reflow routes, every non-ignored interactive accessibility-tree node in the tested role set must have a non-empty accessible name.

### Skip link

The first keyboard Tab on the home page must focus `Skip to main content`, whose target must resolve to exactly one `#main-content` element.

### Reduced motion

With Playwright emulating `prefers-reduced-motion: reduce`:

- the media query must match;
- document smooth scrolling must compute to `auto`;
- sampled link/button transition and animation durations must remain at or below the global reduced-motion cap.

This verifies the existing global reduced-motion rule rather than adding a second styling system.

### 200% reflow equivalent

A 1280-CSS-pixel desktop baseline at 200% browser zoom has roughly 640 CSS pixels available to layout. The smoke therefore checks the reflow consequence at a 640×720 CSS-pixel viewport for:

- `/`
- `/markets`
- `/options`
- `/research`
- `/trader`
- `/paper-trades`

Each route must:

- retain exactly one `main` landmark;
- retain at least one H1;
- avoid page-level horizontal overflow;
- preserve named primary navigation and named interactive accessibility-tree controls.

This is an explicit reflow-equivalent proxy, not a claim that every browser/OS zoom implementation or assistive technology has been manually certified.

## Existing coverage retained

This smoke runs **after** the existing authenticated product/browser journey. It does not replace:

- keyboard command/search/scenario interaction checks;
- paper-planning and backup/restore journey checks;
- authenticated expert/research/paper workflows;
- 320/768/1024 authenticated reflow checks;
- mobile 360px public layout checks;
- database recovery, failed-migration recovery or Auth lifecycle rehearsals.

## What this proves

A passing exact-head rehearsal provides development evidence that the tested public/core routes expose expected Chromium accessibility-tree landmarks/names, do not expose unnamed interactive nodes in the tested role set, honor reduced-motion CSS and reflow without horizontal page overflow at the 200%-zoom equivalent width.

## What this does not prove

This smoke is not:

- WCAG 2.x certification;
- a substitute for manual NVDA, JAWS, VoiceOver or TalkBack testing;
- a full color-contrast audit;
- a complete 200%/400% browser zoom certification across engines;
- production-domain accessibility acceptance.

Production acceptance still requires the real production domain, manual assistive-technology/zoom checks where required, representative content, and the release checklist.
