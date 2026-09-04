# Component Implementation Foundation v0.3

Date: 2026-09-04
Gate: 4 — Development Foundation
Status: IMPLEMENTED IN ISOLATION; NOT YET WIRED TO PRODUCTION DATA

## Evidence and risk primitives
- `EvidenceTag`: qualified evidence type plus optional freshness/source. It has no generic `Verified` state.
- `MetricWithMethodology`: value, unit, period, source, calculation version and methodology link; missing evidence renders `N/A` with an explicit reason.
- `RiskBlock`: assumptions, invalidation, freshness warning and explicit simulated-scenario label.
- `BrokerOrderStatus`: durable execution state including distinct `unknown_reconciling` presentation.

## Guarded workflow primitives
- `OpportunityHeader`: entity/instrument/lifecycle, immutable version, timing, disclosure and evidence context.
- `BrokerConnectionCard`: provider, masked account label, capabilities, sync/reauthorization state; no secret rendering.
- `ExecutionIntentTicket`: exact opportunity/order-draft context and explicit non-submitting review boundary.
- `ConsentGate`: required, non-prechecked acceptance bound to one exact legal-document version.

## Trust / compliance primitives
- `RegistrationIdentity`: legal identity, registration type/identifier, current status, publication permission, validity and verification timestamp/source.
- `EvidenceCoverage`: eligible/evidenced counts, observed window, bounded coverage visual with text equivalent, exclusions and methodology link. Coverage is explicitly not a quality score.
- `StressScenarioTable`: base/stressed result table that marks all rows as simulated and denies any implication of broker/live performance.
- `ComplianceStatusPanel`: safe/public review status, blocking reason, source and next action. It deliberately has no internal-notes prop; internal reviewer notes require a separately authorized component/surface.
- `AuditEventTimeline`: semantic chronological actor/action/resource/version/timestamp/reason display for immutable business-event presentation.

## Visual direction
Components use existing semantic tokens and restrained borders/surfaces rather than introducing a final logo-derived palette. Evidence/state meaning is always paired with text or geometry so color is not the only carrier.

## Safety rules retained
- No unqualified verification badge.
- No optimistic broker-success state.
- No missing-data score substitution.
- Simulation remains simulation.
- Broker reconciliation uncertainty stays visible.
- Execution review is structurally separate from broker submission.
- Consent is never preselected.
- Raw/internal compliance notes cannot flow through the public compliance panel.

## Current boundary
These components are source/UI foundations only. They are not populated with fictional experts, returns or live broker state, and they are not proof of visual production acceptance because direct live Vercel browser/screenshot inspection remains connector-scope blocked.
