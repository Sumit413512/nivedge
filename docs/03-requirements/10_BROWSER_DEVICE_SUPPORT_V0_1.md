# Browser and Device Support Matrix v0.1

## Supported target
- Chromium-based Chrome/Edge: current stable and previous two major versions.
- Firefox: current stable and previous two major versions.
- Safari macOS: current stable and previous two major versions where WebKit capability permits.
- iOS Safari: current stable and previous major version on representative iPhone viewport.
- Android Chrome: current stable on representative mid-range Android viewport.

The policy is rolling rather than hard-coding 2026 version numbers into product requirements.

## Required QA viewport classes
- small mobile approximately 360–390 CSS px;
- large mobile approximately 430 CSS px;
- tablet approximately 768–1024 CSS px;
- desktop approximately 1280–1440 CSS px;
- wide desktop approximately 1728+ CSS px.

## Interaction modes
- mouse/trackpad;
- keyboard only;
- touch;
- screen-reader smoke on critical flows;
- 200% zoom/reflow;
- reduced motion;
- light and dark OS color preference where supported by current design.

## Unsupported / graceful degradation
- obsolete browsers without modern ES/CSS/security support may receive an upgrade message rather than a broken trading/execution surface;
- live order confirmation must never fall back to an insecure browser behavior;
- charts must retain tabular/text alternatives when advanced rendering degrades.

## Release sampling
Every production-quality release must test at minimum one mobile Safari path, one Android/Chromium path and one desktop Chromium path plus keyboard navigation. Major UI or execution changes require the broader matrix.