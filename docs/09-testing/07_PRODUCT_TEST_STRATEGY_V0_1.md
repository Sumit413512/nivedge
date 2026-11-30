# Nivedge Product Test Strategy — v0.1

## 1. Unit
- broker normalizers;
- instrument mapping;
- evidence coverage;
- metric calculations/versioning;
- stress scenario calculations;
- order validation;
- consent/entitlement predicates.

## 2. Database/RLS
For every user-private table test:
- owner allowed;
- different authenticated user denied;
- anon denied;
- org member allowed only for correct role/resource;
- suspended expert cannot publish;
- normal clients cannot mutate broker execution evidence.

## 3. Broker adapter contract
Provider sandbox/mocks:
- auth success/state mismatch/expired code;
- token expiry/reconnect;
- duplicate webhook;
- out-of-order webhook;
- partial fill;
- rejection;
- cancellation/modification;
- ambiguous timeout and reconciliation;
- static-IP/algo capability flags.

## 4. Execution safety
- AAL2/TOTP step-up behavior is executable-tested at freshness and clock-skew boundaries;
- cannot confirm another user's intent or reuse confirmation after an order-draft revision;
- confirmation is consumed once before the logical submission attempt exists;
- global/provider/account/opportunity kill controls are resource-bound and any disabled scope blocks dispatch;
- final pre-trade evaluation rejects stale/withdrawn/non-live/expired opportunities;
- execution-intent validity is half-open (`createdAt <= actionTime < expiresAt`); exact-cutoff pre-trade/dispatch is blocked and malformed windows fail closed;
- broker-command reconstruction rejects persisted or forged dispatch evidence at/after intent expiry;
- broker connection must be active, not require reauthorization and retain `order_place` capability;
- broker successful-sync evidence must exist and remain inside the configured freshness window; exact cutoff passes, stale/missing evidence blocks and future timestamps fail closed;
- durable dispatch and broker-command reconstruction revalidate the persisted broker-sync timestamp against the recorded freshness policy;
- provider execution readiness requires explicit live-access approval, required server credential configuration and provider-required static-IP proof at the exact dispatch timestamp;
- outbound static IP must match registered provider evidence; missing/mismatched evidence blocks and provider/timestamp mismatches fail validation;
- provider-readiness policy/environment/static-IP proof survives ambiguous outcomes and reconciliation;
- market/reference evidence must match the canonical instrument, allowed market state and configured freshness window;
- configured quantity, estimated-notional and explicit-price-deviation limits are executable-tested;
- exact risk acknowledgement and disclosure-version evidence are required;
- margin evidence follows explicit required/optional policy; stale or known-insufficient supplied evidence blocks;
- malformed/cross-resource evidence is rejected separately from normal policy blockers;
- provider-order compatibility requires current exact provider instrument evidence, reviewed segment/product/order/validity mapping, quantity-step/lot alignment and tick-size alignment; missing/expired/ambiguous evidence fails closed;
- MARKET and STOP_MARKET stay blocked from live compatibility/encoding until provider market-protection semantics are modeled;
- `prepared -> dispatched` requires kill-control, pre-trade, provider-readiness and provider-order-compatibility permits at one dispatch timestamp and persists all four proof sets;
- provider-correlation tests assert deterministic binding to exact intent/attempt/broker-connection/provider/idempotency identity, the canonical 20-character format, and sensitivity to any bound-resource change;
- provider-order encoder tests assert exact reviewed Upstox V3, Zerodha regular and DhanHQ V2 request shapes, Nivedge-owned Upstox/Zerodha tags and Dhan correlationId, provider mismatch/tamper rejection and absence of HTTP/credential behavior;
- provider submission-normalizer tests cover trustworthy Upstox/Zerodha acknowledgements, Upstox unexpected multi-order ambiguity, Dhan acknowledgement/terminal rejection mappings, malformed/future provider states, all-provider non-2xx fail-closed behavior and transport uncertainty;
- provider submission transport-plan tests assert exact reviewed Upstox/Zerodha/Dhan origins, paths, content types, non-secret headers and auth descriptors; exact broker-connection credential binding; runtime-frozen policies; internally regenerated encoded requests; absence of secret headers/network calls; deterministic plan identity; and mandatory reconcile-before-resubmit semantics;
- provider reconciliation transport-plan tests cover known-order-ID direct lookup plus Upstox tag, Dhan correlation-ID and Zerodha daily-orderbook exact-tag fallback behavior; exact provider/connection credential binding; deterministic plan identity; absence of HTTP/secret leakage; and mandatory no-automatic-resubmission semantics;
- provider reconciliation-normalizer tests cover exact provider order/tag/correlation identity, fill-aware acknowledged/partial/filled/cancelled/rejected mappings, original-quantity binding, multiple-order correlation conflicts, partial-fill plus terminal ambiguity, unknown future statuses, non-2xx responses and transport uncertainty;
- provider callback reconciliation-trigger tests cover Upstox order-vs-GTT discrimination, exact provider order/canonical-correlation extraction, reconciliation-only handling of claimed fills/trades, Zerodha checksum-present-but-unverified semantics, missing/malformed checksum behavior, Dhan postback identity, chronology-neutral provider timestamps, malformed/cyclic payload rejection and stable key-order-independent payload fingerprints for best-effort duplicate suppression;
- placement acknowledgement never produces fill evidence; ambiguous observations always remain non-retry-safe until reconciliation;
- broker command reconstructs only from the durable safety-authorized attempt;
- missing MFA/recent-auth blocks live execution;
- broker timeout never creates blind duplicate retry, and reconciliation preserves the original dispatch safety proof.

## 5. Evidence integrity
- metric input set hash/version reproducible;
- broker-derived and simulated records never merge silently;
- public metric requires allowed verification/display policy;
- missing periods reduce coverage rather than being interpolated.

## 6. Compliance UX
- registration identity visible where required;
- actionable research gating/consent;
- disclosure links and version evidence;
- simulation/live labels persist in tables/charts/export/share surfaces.

## 7. Accessibility/responsive
Keyboard-only, focus order, semantic landmarks, form errors, dialog focus, screen-reader names, 200% zoom/reflow, reduced motion, 390/768/1440/1728 reference QA.

Development browser acceptance now includes a Chromium accessibility-tree smoke for critical landmarks/names and unnamed interactive controls, first-Tab skip-link focus, computed reduced-motion behavior and 640 CSS-pixel reflow as the explicit 200%-zoom layout equivalent for core routes. Existing 320/360/768/1024 responsive and keyboard journey checks remain in place. This is development regression evidence only; it is not WCAG or manual assistive-technology/browser-zoom certification. See `docs/09-testing/25_DEVELOPMENT_ACCESSIBILITY_REFLOW_SMOKE_2026-12-01.md`.

## 8. Production verification
After each release:
- CI deterministic build/runtime smoke;
- Cloudflare PR preview and stable development deployment health where applicable;
- real live route tests;
- browser console/network errors;
- runtime logs, including the bounded development server-log fatal/secret exposure smoke where the product rehearsal applies;
- screenshots at reference widths;
- UI visual audit;
- broker callback smoke using non-production/sandbox where available;
- post-deploy regression.

Cloudflare workers.dev development rendering and health are independently verified. Production-domain browser/console/network/screenshot acceptance remains a separate release gate; Vercel-specific connector inspection is no longer the only live-development verification path.
