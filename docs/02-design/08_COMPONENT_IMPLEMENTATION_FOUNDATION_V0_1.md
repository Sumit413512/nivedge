# Component Implementation Foundation v0.2

Date: 2026-09-04
Gate: 4 — Development Foundation
Status: IMPLEMENTED IN ISOLATION; NOT YET WIRED TO PRODUCTION DATA

## Evidence and risk primitives
- `EvidenceTag`: qualified evidence type plus optional freshness/source. It has no generic `Verified` state.
- `MetricWithMethodology`: metric value, unit, period, source, calculation version and methodology link; missing evidence renders `N/A` with an explicit reason.
- `RiskBlock`: risk assumptions, invalidation, freshness warning and explicit simulated-scenario label.
- `BrokerOrderStatus`: maps durable execution state to human-readable status and keeps `unknown_reconciling` distinct from rejected/filled outcomes.

## Guarded workflow primitives
- `OpportunityHeader`: identity/instrument/lifecycle, immutable opportunity version, timing, disclosure and evidence context before any action surface.
- `BrokerConnectionCard`: provider, masked account label, capabilities, sync/reauthorization state; no secret/token/credential rendering.
- `ExecutionIntentTicket`: live-order review context with exact opportunity version, account/instrument/order parameters, unavailable-cost handling, risk context and explicit non-submitting boundary. It states the server-side checks required before future submission.
- `ConsentGate`: required, non-prechecked acceptance bound to one exact legal-document version.

## Visual direction
Components use existing semantic tokens and restrained borders/surfaces rather than introducing a final logo-derived palette. Evidence types use text, marker geometry and border treatment so color is never the sole carrier of meaning.

## Safety rules retained
- No unqualified verification badge.
- No optimistic broker-success state.
- No missing-data score substitution.
- Simulation is labelled as simulation.
- Broker reconciliation uncertainty stays visible.
- Execution review is structurally separate from actual broker submission.
- Consent is never preselected.

## Current boundary
These components are source/UI foundations only. They are not populated with fictional experts, returns or live broker state, and they are not yet proof of visual production acceptance because direct live Vercel browser/screenshot inspection remains connector-scope blocked.
