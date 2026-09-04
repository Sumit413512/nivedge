# Product Analytics Requirements v0.1

This document covers product telemetry, distinct from the trading analytics/scoring specification.

## Principles
- analytics measures product behavior without collecting raw broker credentials, raw order/fill payloads, PAN/KYC identifiers or unnecessary personal data;
- event names are versioned and documented;
- consent/cookie requirements are resolved before non-essential browser tracking;
- operational/audit logs are not replaced by marketing analytics.

## Core event families
### Acquisition / public trust
`public_page_view`, `methodology_view`, `verification_explainer_view`, `expert_directory_view`, `expert_profile_view`.

### Onboarding
`signup_started/completed`, `terms_presented/accepted`, `broker_connect_started/completed/failed/reconnect_required`.

### Evaluation
`expert_compare_started`, `evidence_dimension_opened`, `opportunity_viewed`, `stress_test_started/completed`, `paper_follow_started/stopped`.

### Execution funnel
`execution_review_opened`, `execution_confirmation_abandoned`, `execution_confirmation_submitted`, `broker_submission_result_classified`.
Never include broker tokens or raw sensitive request bodies in event properties.

### Expert workflow
`expert_onboarding_started`, `regulatory_review_state_changed`, `evidence_import_state_changed`, `opportunity_draft_created`, `opportunity_version_published/withdrawn`.

## Required common properties
- schema version;
- application environment;
- route/surface;
- coarse actor type/capability if safe;
- evidence classification where relevant;
- provider key only if non-sensitive;
- correlation identifier suitable for troubleshooting but not a credential.

## KPIs to evaluate after real data exists
- broker connection success/reconnect rate;
- percentage of expert evaluations that open methodology/evidence details;
- stress-test usage before follow/execution;
- paper-to-live conversion with risk controls intact;
- execution confirmation failure/unknown-state rate;
- evidence ingestion/reconciliation completeness;
- support/grievance and trust-related abandonment signals.

## Prohibited vanity analytics
Do not optimize for trade count, churn-inducing notifications or transaction frequency in ways that conflict with user risk outcomes or regulatory obligations.