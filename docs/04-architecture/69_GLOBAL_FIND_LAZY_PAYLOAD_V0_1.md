# Global Find Lazy Payload v0.1

Date: 2026-12-06
Status: Stage 14 internal performance hardening
Scope: route-wide global Find launcher/dialog client boundary

## Baseline

The last verified pre-change mobile production-browser run on main measured cold same-origin script
transfer of roughly 150-157 KB on most public routes and 178,849 bytes on Trader. Find became ready
in roughly 336-415 ms. The existing acceptance ceiling remains 1,800 ms for command readiness.

## Change

The site header retains a small, immediately interactive Find launcher that owns the visible trigger,
`aria-expanded`, the global `/` shortcut, Escape dismissal and trigger focus restoration.

The dialog markup/state, static destination catalog and reviewed index/crypto/FX symbol-search
payload load only after Find opens. The lazy boundary uses React `lazy()` + `Suspense`. It does
not defer the visible trigger and adds no provider, broker, database or network search I/O.

## Measurement boundary

`scripts/smoke-browser-performance.mjs` measures same-origin route script transfer that completes
by the navigation load event. It then opens Find and separately records `commandReadyMs`. CI can
therefore verify that the optional search payload leaves the cold route while the command remains
responsive.

The first successful exact PR build measured a consistent cold-JavaScript reduction across all 11
mobile routes: 1,672-1,948 bytes (about 1.1-1.3%). Trader, the largest measured route, moved from
178,849 to 176,929 bytes. The CI cold-script ceiling is therefore tightened from 225,000 to
190,000 bytes, leaving bounded regression margin above the measured maximum without erasing the
improvement.

Find readiness is measured from the user open action to the dialog becoming ready. It is not measured
from navigation start, so route-load time cannot hide a slow lazy chunk.

## Regression controls

CI requires the launcher to retain the keyboard/accessibility contract while containing no reviewed
symbol-search import or destination catalog. The lazy dialog must retain dialog semantics, autofocus
and approved symbol search. Existing product-shell/browser journeys, typecheck/build, Cloudflare
preview and mobile performance acceptance remain mandatory.

No provider entitlement, Auth, persistence, DNS, publication or execution behavior changes.
