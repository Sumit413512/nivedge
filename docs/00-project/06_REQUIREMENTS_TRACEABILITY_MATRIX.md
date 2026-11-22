# Nivedge Requirements Traceability Matrix v0.9

Date: 2026-11-20

## Launch acceptance baseline

Reviewed 2026-11-20 against [product requirements](../03-requirements/01_PRODUCT_REQUIREMENTS_V0_1.md) and [the working checkpoint](CURRENT_WORKING_CHECKPOINT.md). Count a requirement as accepted after its launch acceptance check has recorded evidence. This unweighted count covers the 16 named MVP product requirements. Production operations and later market expansions have separate acceptance criteria.

**Product scope approved: 16/16.** The project owner approved PR-001 through PR-016 on 2026-11-20.

**Launch acceptance evidence: 0/16.** The approved requirements below each have a separate release check.

| ID | Requirement | Evidence in the current baseline | Launch acceptance still required |
|---|---|---|---|
| PR-001 | Expert identity | Private development application and review workflow | Review a real application, verify registration and disclosures, then test expiry and suspension. |
| PR-002 | Secure broker connection | Provider capability and transport contracts | Complete an approved authorization, reconnect/disconnect and verify server-only credential storage. |
| PR-003 | Broker evidence ingestion | Normalization and reconciliation contracts | Ingest real orders and fills, deduplicate replays and reconcile corrections with source provenance. |
| PR-004 | Immutable publication | Development draft, independent review, immutable snapshot and withdrawal | Approve and publish a real opportunity. Verify amendments, withdrawal and immutable history. |
| PR-005 | Evidence Passport | Passport read-model foundations | Display approved broker-derived evidence with coverage and the applicable verification layer. |
| PR-006 | Discovery and comparison | Public expert and opportunity routes | Discover and compare approved records through the same standardized measures. |
| PR-007 | Stress Lab | Stress-test contracts and calculations | Complete the user flow with explicit assumptions, simulation labels and insufficient-data states. |
| PR-008 | Paper Follow | Durable development lifecycle and reviewed development publication-to-plan flow | Create a plan from an approved source under normal user identity, track it with approved data and verify the portfolio end to end. |
| PR-009 | Confirmed live order | Confirmation, safety controls and reconciliation contracts | Verify an approved broker order through review, confirmation, fills, cancellation and uncertain-status recovery. |
| PR-010 | Execution journal and delta | Development journal and deterministic delta calculation | Verify the delta and journal against actual reconciled broker fills. |
| PR-011 | Versioned consent | Development consent rehearsal uses the existing versioned consent schema | Verify approved terms/disclosure acceptance and re-consent under normal user identity. |
| PR-012 | Compliance review | Private expert and opportunity review workflows | Verify production reviewer queues, approval, suspension and audit history. |
| PR-013 | Private access and secrets | Development identity and paper access policies | Verify isolation across launch modules and server-only broker secrets. |
| PR-014 | Metric auditability | Provenance and calculation foundations | Reproduce published metrics from versioned inputs with recorded lineage. |
| PR-015 | Authorized market data | Provider registry and private development ingestion boundary | Verify entitlements, freshness and ingestion against an approved real feed. |
| PR-016 | Accessible responsive journeys | Responsive shell and development paper browser evidence | Verify launch journeys on supported devices with keyboard, error, loading and empty states. |

## Earlier project controls


| ID | Requirement | Source | State | Evidence / next gate |
|---|---|---|---|---|
| REQ-001 | Product is Nivedge | User/master | VERIFIED | Repository/product documentation |
| REQ-002 | Official logo supplied later; do not invent final logo | User/master | CONTROLLED | Temporary text wordmark only |
| REQ-003 | India-first broker-connected trading intelligence + expert marketplace | Authoritative user definition | VERIFIED SPEC | Charter, Vision, PRD |
| REQ-004 | Broker execution data is a core evidence source | User definition | VERIFIED SPEC | Evidence architecture/data model; provider agreements pending |
| REQ-005 | Traders can discover/compare experts/opportunities | User definition | VERIFIED SPEC / PROTOTYPE | PRD, IA, public experts empty state |
| REQ-006 | Traders can stress-test before following/execution | User definition | VERIFIED SPEC | Analytics/scoring spec; implementation later |
| REQ-007 | Paper follow is distinct from live execution | User definition + trust controls | VERIFIED SPEC | Domain types, journeys, feature inventory |
| REQ-008 | Live execution uses trader's own broker account | User definition | VERIFIED SPEC | Broker architecture; provider approvals pending |
| REQ-009 | MVP live order requires explicit user confirmation | Regulatory architecture decision | VERIFIED SPEC | ADR + domain contracts |
| REQ-010 | No discretionary/expert-controlled auto-follow in MVP | Regulatory architecture decision | VERIFIED CONTROL | PRD/MVP scope/ADR |
| REQ-011 | Broker evidence, Nivedge analytics and regulatory performance verification remain separate | Product trust decision | VERIFIED SPEC | Verification taxonomy/ADR/UI methodology |
| REQ-012 | No fabricated experts/returns/testimonials/claims | User/master | VERIFIED CONTROL | Public shell uses real empty states only |
| REQ-013 | Published opportunities are versioned/immutable | Integrity requirement | VERIFIED SPEC | Domain contract/data model; implementation later |
| REQ-014 | Evidence provenance/coverage/freshness is visible | Product requirement | VERIFIED SPEC | Evidence Passport/analytics specs |
| REQ-015 | Every exposed Supabase product table has RLS | Supabase/security | VERIFIED FOR DEVELOPMENT SCOPE | Dedicated development migrations and isolated paper access tests; launch schema acceptance pending |
| REQ-016 | Broker/service credentials remain server-only | Security | VERIFIED DESIGN | Env contract, threat model, ADR; runtime implementation later |
| REQ-017 | Versioned legal documents and consent evidence | Compliance/privacy | DESIGNED | Core schema draft + legal requirements |
| REQ-018 | Expert regulatory identity/eligibility is represented explicitly | India-first compliance | DESIGNED | Core schema draft; final rules pending counsel |
| REQ-019 | Qualified review of SEBI operating model before launch | Regulatory research | BLOCKED EXTERNAL | GitHub issue #6 |
| REQ-020 | Production broker approval/contract and capability matrix | External integration | BLOCKED EXTERNAL | GitHub issue #7 |
| REQ-021 | Market-data rights documented before platform redistribution | Regulatory/commercial | BLOCKED EXTERNAL | Third-party inventory / issue #7 |
| REQ-022 | DPDP/privacy controls mapped to actual collected data | India privacy | IN PROGRESS | Privacy/data retention/data-classification specs; final implementation later |
| REQ-023 | Accessible user-facing web product | Master/NFR | VERIFIED SPEC | WCAG 2.2 AA target; Gate 6 evidence later |
| REQ-024 | Responsive mobile/tablet/desktop/wide QA | Master | DEVELOPMENT COVERAGE | Browser/device matrix and development workspace checks; production journeys pending |
| REQ-025 | Performance budgets and production measurement | Master/NFR | VERIFIED SPEC | Performance requirements; production evidence later |
| REQ-026 | SEO stays disabled until launch/legal readiness | Integrity/SEO | IMPLEMENTED CONTROL | noindex baseline + SEO spec |
| REQ-027 | Structured operational/security/audit logging with redaction | Security/ops | VERIFIED SPEC | Logging requirements; implementation later |
| REQ-028 | GitHub CI is deterministic and secret/change-control aware | Master | VERIFIED IMPLEMENTED | `npm ci`, secret scan, product/change gates, build/runtime smoke |
| REQ-029 | Supabase migrations are reviewed before production application | Master/security | VERIFIED IMPLEMENTED CONTROL | Reviewed migrations and guarded development promotion; production application remains pending |
| REQ-030 | Backup/recovery/incident/rollback/release/live acceptance are documented | Master | VERIFIED SPEC | `docs/07-operations/` |
| REQ-031 | Deployment environment is verified against the current release | Release records | DEVELOPMENT VERIFIED | Cloudflare Workers development release; production hosting acceptance pending |
| REQ-032 | Gmail is human/business ops only until transactional provider is selected | Architecture decision | VERIFIED CONTROL | Email/service inventory |
| REQ-033 | Real production must be browser/console/network/screenshot verified | Master | PENDING PRODUCTION ACCEPTANCE | Development release has browser and HTTP evidence; production pilot required |
| REQ-034 | Master 50-document documentation set exists before full coding | Master | VERIFIED STRUCTURE | Documentation completeness matrix; final handover remains intentional skeleton |
| REQ-035 | Product scoring must expose evidence/risk dimensions and avoid unsupported guaranteed probability | Trust/product | VERIFIED SPEC | Analytics Scoring Spec |
| REQ-036 | Official legal pages are versioned and match real operating model | Master/compliance | REQUIREMENTS COMPLETE / COPY BLOCKED | Legal page requirements; final counsel/entity/provider facts pending |

## Traceability rule
Implementation commits must reference the requirement/ADR/issue they satisfy. A requirement moves to VERIFIED IMPLEMENTED only after source, tests and appropriate runtime/live evidence exist; specification alone is not implementation.
