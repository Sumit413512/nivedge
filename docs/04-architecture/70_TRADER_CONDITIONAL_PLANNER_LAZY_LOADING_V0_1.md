# Trader Conditional Planner Lazy Loading v0.1

Date: 2026-12-06
Status: Reviewed Stage 14 performance slice
Scope: public Trader client bundle only
Not in scope: planner behavior changes, provider/broker activation, persistence, production Auth or execution

## Measured problem

The local production mobile Chromium smoke identified `/trader` as the largest measured cold route at
about **176.9 KB** of same-origin JavaScript against the then-current 190 KB regression ceiling.

The Trader client workspace eagerly imported two sizeable planners even when neither could render on the
default route:

- the Indian options manual paper planner, which requires a reviewed underlying symbol;
- the broker-linked manual cash planner, which requires a supported broker instrument and the relevant
  no-published-setup state.

Default `/trader` supplies neither context.

## Change

Both planners remain the same existing client components, but their imports move behind Next.js dynamic
boundaries. The default route therefore does not need their implementation chunks during cold initial load.

The split does **not** change:
- input validation;
- paper-only labels;
- session-only draft storage;
- broker/provider boundaries;
- order/execution behavior;
- option reference evidence;
- authorization or persistence.

No `ssr: false` escape hatch is used. Planner routes retain normal rendering semantics and load the
same component when their existing condition becomes true.

## Measured acceptance

Exact reviewed PR-head browser smoke:

- `/trader` script transfer: **172,449 bytes**;
- previous measured checkpoint: about **176.9 KB**;
- LCP: about **168 ms**;
- Find open-to-ready: about **837 ms**;
- disabled-Auth session probes: **0**.

Because the reduction is measurable rather than theoretical, the global cold same-origin JavaScript
ceiling is tightened from 190,000 to **185,000 bytes**.

## Regression protection

Acceptance requires:
- no eager static imports of either conditional planner in `trader-workspace.tsx`;
- the existing Trader source, typecheck, build, runtime and browser journeys remain green;
- option and broker planner workflows still render when their exact context is supplied;
- cold browser performance remains below the new 185 KB ceiling.

Passing this local smoke remains deterministic CI evidence only; it is not field p75 performance evidence.
