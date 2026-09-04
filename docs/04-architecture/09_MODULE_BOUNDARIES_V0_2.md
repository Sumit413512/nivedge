# Nivedge Module Boundaries v0.2

## Principle
Nivedge is a modular monolith at MVP scale, not a premature microservice mesh. Next.js provides the web/BFF boundary; Supabase/Postgres provides durable data/auth; broker providers are isolated behind adapters. Modules communicate through typed domain contracts and explicit persistence interfaces.

## Modules
### Identity / Access
Owns user profile linkage, sessions, organization membership and capability resolution. Authentication proves identity; authorization separately checks capability + resource ownership.

### Legal / Consent
Owns versioned legal documents, effective versions and immutable consent evidence. It does not own marketing copy or regulatory eligibility.

### Expert / Compliance
Owns expert organizations/profiles, regulatory source records, eligibility/publishing state, conflicts and review state. Internal compliance source data is not the same table/view as the eventual public expert projection.

### Opportunity
Owns opportunity lifecycle and immutable published versions. Material changes create successor versions; follower/execution references bind to the exact version.

### Evidence
Owns provenance references, broker-derived event normalization, coverage/freshness/exclusions and evidence classification. It does not silently transform paper/simulation into live evidence.

### Analytics / Stress
Consumes versioned evidence and methodology versions to produce Nivedge-calculated metrics/scenarios. Outputs carry calculation version, inputs/window and evidence source classification.

### Broker Connectivity
Provider adapters normalize auth capability, account metadata, order/fill retrieval and order submission. Provider-specific payloads do not leak into UI/domain logic.

### Paper Portfolio
Owns virtual follows/positions/fills with explicit simulation assumptions. It never shares live-execution state tables.

### Live Execution
Owns user execution intent, confirmation snapshot, idempotency key, broker submission state and reconciliation. It cannot be invoked by expert publication code.

### Audit / Operations
Owns append-oriented high-risk business audit events and operational exception queues. Debug logs are not a substitute for business audit records.

## Dependency direction
UI -> server actions/route handlers -> domain modules -> repositories/adapters -> Supabase/broker services.

Browser clients may read/write only explicitly safe Supabase surfaces protected by RLS. Sensitive expert administration, broker tokens, execution submission and compliance decisions flow through server-controlled code.

## External dependency isolation
Broker, email, market-data, PaRRVA/regulatory and observability providers each use an adapter boundary. Replacing a provider must not change the core opportunity/evidence/execution semantics.

## Transaction boundary
Local database state changes use Postgres transactions where possible. Broker submission is external and cannot participate in the database transaction; therefore execution uses durable intent/state + idempotency + later reconciliation rather than pretending distributed atomicity.