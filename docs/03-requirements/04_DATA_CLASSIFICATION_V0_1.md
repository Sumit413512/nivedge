# Data Classification v0.1

## C0 — Public
Examples: approved public product copy, methodology, publicly displayable expert identity/registration fields, published opportunity content approved for public display, public legal documents.
Controls: integrity/versioning; no private fields piggybacked into public payloads.

## C1 — Internal
Examples: feature flags, non-sensitive operational metadata, internal documentation, connector capability definitions.
Controls: authenticated staff access where exposed; avoid public indexing.

## C2 — Confidential personal/business data
Examples: account profile, email/phone, organization membership, expert onboarding artifacts, complaint records, consent evidence, notification preferences.
Controls: authenticated authorization/RLS, encryption in transit/at rest by platform, purpose/retention rules, no analytics leakage.

## C3 — Restricted trading/account data
Examples: broker account references, positions, orders, fills, transaction/evidence history, strategy-follow records, execution intents, reconciliation exceptions.
Controls: owner/authorized-role RLS, server-side authorization, minimization, audit trail, restricted support access, no public cache, careful export/deletion/legal-hold behavior.

## C4 — Secrets / security credentials
Examples: broker access/refresh tokens, provider app secrets, Supabase secret/service-role keys, database credentials, signing secrets, email API keys.
Controls: secret manager/environment only; never Git/database public schema/client bundle/logs/analytics; rotation and incident procedure required.

## Derived evidence classifications
- Broker-derived analytics inherit at least C3 until explicitly aggregated and approved for publication.
- Public expert evidence summaries may become C0 only through an approved publication rule; raw account/trade data remains C3.
- Simulation/backtest data must preserve its source label and cannot be upgraded to broker-derived or regulatory-verified status.
- PaRRVA/regulatory verification evidence uses its own provenance type and display restrictions.

## Sensitive-field design rules
- Store provider account identifiers separately from display labels.
- Do not store raw broker credentials where a shorter-lived token/reference model is available.
- Hash or tokenize identifiers when exact value is unnecessary.
- Retain immutable consent/audit evidence only to the extent required by product/legal obligations.

## Classification review trigger
New data field, new broker capability, new analytics event, new export, new third-party processor, or new public surface requires classification review before production use.