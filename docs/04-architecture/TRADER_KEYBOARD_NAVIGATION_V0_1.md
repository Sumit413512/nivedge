# NIVEDGE Trader Desktop Keyboard Navigation v0.1

Date: 2026-12-05  
Roadmap stage: 14 — Performance and mobile trading quality  
Scope: internal development capability

## Purpose

This slice adds desktop keyboard navigation to the existing Trader workspace without creating a second navigation model and without attaching any keyboard shortcut to trading mutations.

The shortcut layer reuses the existing search control and section refs already used by the Trader action bar.

## Reviewed bindings

- `Alt+Shift+F` — focus Trader search.
- `Alt+Shift+I` — show Trade Ideas and restore the All filter.
- `Alt+Shift+D` — focus Setup details.
- `Alt+Shift+P` — focus Paper Trade.
- `Alt+Shift+O` — focus Paper positions.
- `Alt+Shift+J` — focus Journal / Timeline.

The site-wide `/` shortcut remains owned by the global NIVEDGE command palette and is intentionally not reused.

## Safety boundary

The shortcut resolver has an explicit navigation-only action allowlist.

It contains no action for:

- saving a paper plan;
- calculating or creating a paper fill;
- opening or closing a position;
- broker authorization;
- live submission;
- cancellation/modification;
- notification delivery;
- persistence.

The Trader presentation layer still carries the existing no-provider/no-persistence source guards.

## Input suppression

A shortcut is ignored when:

- the event target is an input, textarea, select or editable element;
- the key event is a repeat;
- IME composition is active;
- Ctrl or Meta is held;
- the event was already prevented;
- the reviewed Alt+Shift chord is not present;
- the key is outside the allowlist.

This prevents navigation shortcuts from interrupting search, paper-plan fields, notes, selection controls or other edit contexts.

## Accessibility and discovery

Interactive controls expose `aria-keyshortcuts` for their reviewed binding.

A compact desktop-only shortcut guide is rendered in the Trader action bar. It is hidden below the existing 860px responsive breakpoint because the feature is a desktop keyboard enhancement, not a replacement for touch controls.

Every navigation action moves programmatic focus to the same existing focusable section used by the visible action-bar buttons. Reduced-motion preference continues to control scroll behavior.

## Verification

`scripts/test-trader-keyboard-shortcuts.mjs` verifies:

- the exact action allowlist and unique key mapping;
- case-insensitive shortcut resolution;
- editable/repeat/composition/Ctrl/Meta/default-prevented suppression;
- absence of the global `/` key from Trader mappings;
- navigation-only source boundaries;
- listener cleanup;
- accessibility metadata;
- desktop/mobile guide behavior;
- presence of real product-browser shortcut coverage.

The isolated product browser journey verifies:

- `Alt+Shift+F` focuses Trader search;
- navigation remains suppressed while that editable field owns focus;
- Trade Ideas, Setup details, Paper Trade, Paper positions and Journal each receive focus from their reviewed shortcut;
- the existing paper-planning journey continues afterward.

No market-data, broker, Auth, persistence or production capability is activated by this slice.
