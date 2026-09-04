# Nivedge Logical Data Model — v0.1

No migration has been applied yet.

## Identity / organisation
- `profiles` — app profile keyed to auth user.
- `organizations` — research entities / internal organizations.
- `organization_memberships` — role membership.
- `user_security_settings` — non-secret security state.

## Expert/compliance
- `expert_profiles`.
- `regulatory_registrations` — registration number/type/legal name/status/effective dates/evidence.
- `expert_disclosures` — conflicts/business/disclosure versions.
- `expert_documents` — metadata for controlled storage objects.
- `expert_publication_permissions` — compliance-controlled capability state.

## Research/opportunities
- `opportunities` — stable ID/owner/current state.
- `opportunity_versions` — immutable research versions.
- `opportunity_instruments` — canonical instrument mapping.
- `research_artifacts` — rationale/report metadata.
- `opportunity_disclosures`.

## Broker/connectivity
- `broker_connections` — user/broker/status/capabilities/non-secret metadata.
- `broker_connection_secrets` — PRIVATE/SERVER-ONLY encrypted token material, not exposed through PostgREST.
- `broker_instrument_mappings`.
- `broker_sync_runs`.
- `raw_broker_events` — restricted immutable evidence with source hash/received time.

## Execution evidence
- `broker_orders`.
- `broker_order_events`.
- `broker_trades` / `broker_fills`.
- `execution_attributions` — link fill/order to opportunity version when evidence supports it.
- `execution_outcomes` — normalized closed/realized calculations.

## Performance/evidence
- `metric_definitions` — name/version/methodology/display policy.
- `metric_runs` — calculation version/time/input-set hash.
- `expert_metric_values`.
- `evidence_sets` — source coverage/count/time window.
- `performance_verifications` — broker-provenance status, PaRRVA/regulatory status, evidence refs, validity.

## Stress / paper
- `stress_runs`.
- `stress_scenarios`.
- `stress_results`.
- `paper_follows`.
- `paper_orders`.
- `paper_fills`.

## User live execution
- `execution_intents`.
- `execution_confirmations`.
- `live_order_requests`.
- `execution_journal_entries`.

## Marketplace/access
- `expert_follows`.
- `watchlists` / `watchlist_items`.
- `entitlements`.
- `commercial_agreements` — later, after fee/legal model.

## Legal/consent/ops
- `terms_versions`.
- `user_consents`.
- `complaints`.
- `incidents`.
- `audit_events`.
- `security_events`.

## Data classification
### Public candidates
Approved expert profile fields, registration identity, permitted public research metadata, methodology, public verification state.

### User-private
Broker connection metadata, orders/trades/fills, paper portfolio, execution intents/journal, account-specific settings.

### Highly restricted/server-only
Broker tokens/secret material, raw provider callbacks containing sensitive identifiers, admin/compliance notes, security events.

## Data integrity principles
- Opportunity versions are append-only after publication.
- Broker raw events retain source timestamp + ingest timestamp + source event/order IDs + content hash where practical.
- Derived metrics reference immutable input/evidence-set IDs and calculation version.
- Deletion/retention must reconcile privacy rights with securities/audit/legal retention obligations; do not hard-delete regulated evidence without policy review.
