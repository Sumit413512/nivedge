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
- cannot confirm another user's intent;
- cannot confirm twice;
- stale/withdrawn opportunity blocks execution;
- confirmation revalidates server-side order draft;
- quantity/notional/risk validation;
- missing MFA/recent-auth blocks live execution;
- broker timeout never creates blind duplicate retry.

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
Keyboard-only, focus order, semantic landmarks, form errors, dialog focus, screen-reader names, 200% zoom, reduced motion, 390/768/1440/1728 reference QA.

## 8. Production verification
After each release:
- CI deterministic build/runtime smoke;
- Vercel deployment success;
- real live route tests;
- browser console/network errors;
- runtime logs;
- screenshots at reference widths;
- UI visual audit;
- broker callback smoke using non-production/sandbox where available;
- post-deploy regression.

Real live Vercel verification remains blocked until connector scope is reauthorized.
