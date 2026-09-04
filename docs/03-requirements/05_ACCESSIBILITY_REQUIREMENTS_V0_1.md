# Accessibility Requirements v0.1

Target: WCAG 2.2 AA for user-facing web product surfaces.

## Structure and navigation
- One clear page title and logical heading hierarchy.
- Semantic landmarks (`header`, `nav`, `main`, `footer`) and skip navigation.
- Keyboard-accessible navigation, dialogs, menus, tabs, filters and confirmation flows.
- Focus is visible and restored predictably after route changes/dialog closure.

## Forms and high-risk actions
- Every field has a programmatic label and instructions where needed.
- Validation errors identify the field and recovery action; errors are announced to assistive technology.
- Live-order confirmation cannot rely on color, position or icon alone.
- Destructive/financial actions require an explicit control with accessible name and state.

## Data visualization
- Charts never serve as the sole representation of risk/performance.
- Provide table/text summary, metric definitions and units.
- Positive/negative status is not encoded by red/green alone.
- Tooltips are keyboard and touch accessible or have equivalent inline details.

## Motion and timing
- Respect `prefers-reduced-motion`.
- No essential information conveyed only through animation.
- Session/time-sensitive actions warn users and provide recovery where security permits.

## Touch and responsive behavior
- Interactive targets are comfortably operable on mobile.
- Zoom to 200% must not hide critical content/actions.
- Reflow must avoid horizontal scrolling for primary content at supported widths except intrinsically two-dimensional data where an accessible alternative exists.

## Content
- Plain, precise financial/risk language.
- Acronyms such as RLS, RA, PaRRVA and API are expanded on first contextual use where the audience may not know them.
- Evidence labels use words in addition to icons/badges.

## Testing
Required before production acceptance: automated accessibility scan, keyboard-only walkthrough, screen-reader smoke on critical flows, zoom/reflow check, reduced-motion check, contrast review and manual error/form audit.