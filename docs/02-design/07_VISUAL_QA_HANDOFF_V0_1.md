# Visual QA and Design Handoff v0.1

## Figma-ready handoff structure
For each screen/frame capture: route/screen ID, user role, purpose, data dependencies, component references, breakpoint/reference frame, states, keyboard/focus notes, validation/errors, event instrumentation, requirement IDs and open legal/content flags.

## Pixel-level review checklist
### Hierarchy
- Can a user identify page purpose, evidence provenance, risk and primary safe next action within one scan?
- Are performance numbers visually subordinate to provenance/sample/risk context where required?

### Spacing/alignment
- Consistent semantic spacing tokens.
- Tables/metric columns align numerically.
- No accidental card-grid repetition for unrelated information.
- Dense desktop surfaces still preserve grouping and readable scanning.

### Typography
- No decorative headline scale that overwhelms financial/risk detail.
- Data uses tabular numerals.
- Long methodology/legal explanations remain readable.

### Responsive
Audit at 390, 768, 1440 and 1728 references plus intermediate widths. Check overflow, sticky elements, dialogs, tables, long expert names, long instrument names, large numbers, empty states and browser zoom.

### Trading safety
- Live vs Paper vs Simulation cannot be confused at a glance.
- Execution confirmation shows exact mode/provider/account/instrument/side/quantity/order type/version.
- Positive green color is not used as celebratory persuasion.
- Unknown/reconciling is not styled like failure or success.

### Accessibility
Focus indicator, heading/landmark structure, contrast, touch targets, errors, non-color status cues, reduced motion and chart alternatives.

### Anti-template / anti-AI appearance
Reject: generic gradient blobs, decorative AI sparkles, fabricated dashboard charts, unexplained KPI cards, excessive pill badges, copied landing-page phrases, stock testimonials/logos and inconsistent component styling.

## Screenshot acceptance workflow
1. Deploy preview/production eligible source.
2. Capture real rendered screens at required viewports.
3. Annotate each issue with route, viewport, severity (critical/high/medium/low), evidence and requirement/component reference.
4. Repair root cause in token/component/layout/content contract where possible.
5. Regression capture affected and neighboring screens.
6. Preserve before/after evidence for production acceptance.

Live Vercel screenshots remain blocked until integration scope is authorized; this document defines the required review, not a false claim that it occurred.