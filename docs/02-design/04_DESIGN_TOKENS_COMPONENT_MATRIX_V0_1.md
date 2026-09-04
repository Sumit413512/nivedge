# Nivedge Design Tokens and Component Matrix v0.1

Status: Figma-ready design contract. Official logo, final accent palette and final brand typeface remain intentionally unset.

## Design principle
Nivedge should read like a serious research/execution product: clear hierarchy, restrained surfaces, high information density when useful, and explicit evidence/risk language. It must not visually reward trade frequency or imitate a casino/crypto promotion.

## Semantic token model
Use semantic names in Figma/code so final brand choices can change without rewriting component meaning.

### Color roles
- `bg/canvas`, `bg/subtle`, `bg/elevated`.
- `text/primary`, `text/secondary`, `text/tertiary`, `text/inverse`.
- `border/default`, `border/strong`, `border/focus`.
- `accent/primary`, `accent/subtle` — final family selected after official logo.
- `state/info`, `state/success`, `state/warning`, `state/danger`, `state/disabled`.
- evidence-specific semantic roles: `evidence/broker`, `evidence/regulatory`, `evidence/paper`, `evidence/simulation`, `evidence/insufficient`.

Evidence/state colors never carry meaning alone; pair text label/icon/pattern.

### Typography roles
- Display: restrained hero/section statements; not used for metric inflation.
- Heading 1–4: clear research hierarchy.
- Body: long-form readable explanatory copy.
- Label: compact metadata/status.
- Data: tabular numerals for prices, percentages, quantities and timestamps.
- Code/identifier: optional monospace for order/provider IDs only where useful.

Final font families remain brand-open. Current implementation may use a system-safe fallback until typography is frozen.

### Spacing / layout
4px base with 8px dominant rhythm. Recommended semantic spacing: `2, 4, 8, 12, 16, 24, 32, 48, 64, 96`.
Grid max width depends on surface: editorial public pages narrower; comparison/data workspaces wider.

### Radius / elevation
Small, restrained radii. Avoid pill-shaped containers by default. Use border/surface hierarchy before shadows. Elevated overlays/dialogs use modest shadow only to communicate stacking.

## Core component contracts

### EvidenceTag
Props: evidence type, freshness, optional source. States: broker-derived, regulatory-verified, paper, simulation/backtest, insufficient/unavailable. Cannot render generic `Verified` without a qualifier.

### RegistrationIdentity
Displays expert/entity name, registration category/identifier where legally displayable, status timestamp/source, disclosure link and unresolved status. Must support suspended/expired/unverified states.

### EvidenceCoverage
Shows observed coverage/window/sample/exclusions and methodology entry point. Never converts missing data into a positive score.

### MetricWithMethodology
Metric + unit + period + source + calculation version + methodology tooltip/link. Handles N/A/insufficient sample explicitly.

### OpportunityHeader
Expert identity, instrument/market, publication time, immutable version, lifecycle status, evidence classification and disclosure flags. Live CTA never precedes risk/version context.

### RiskBlock
Risk assumptions, stop/invalidity where applicable, downside/scenario information and stale-data warning. Danger state is not decorative.

### StressScenarioTable
Base/adverse scenarios with input assumptions and result differences. Every output labelled simulated scenario.

### ExpertComparisonTable
Pinned identity on narrow screens; horizontal scroll allowed for genuinely tabular comparison. Users can open definitions for every comparison dimension.

### BrokerConnectionCard
Provider, masked account label, capabilities, data freshness, token/reconnect state and revoke action. Never displays credentials.

### ExecutionIntentTicket
Opportunity version, provider/account, instrument, side, quantity, order type, price context, risk acknowledgement and explicit confirmation. Separate review and submit states.

### BrokerOrderStatus
States: preparing, submitted, acknowledged, open, partial, filled, rejected, cancelled, unknown/reconciling. Unknown is visually distinct from failed/success.

### ConsentGate
Legal document title/version/effective date, key acknowledgement and acceptance action. No pre-checked consent.

### ComplianceStatusPanel
Review status, blocking reason, source/actor and next action; sensitive admin notes separate from public explanation.

### AuditEventTimeline
Actor/action/resource/version/timestamp/reason with filters; immutable evidence presentation.

## Interaction rules
- Primary CTA count stays low; execution CTA cannot compete with evidence/risk review.
- Dialogs focus the first safe element, trap focus and restore focus on close.
- Disabled controls explain prerequisite where practical.
- Optimistic UI is prohibited for broker execution success and legal/compliance state changes that require authoritative acknowledgement.