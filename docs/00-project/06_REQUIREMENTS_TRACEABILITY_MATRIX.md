# Nivedge Requirements Traceability Matrix v0.8

Date: 2026-09-04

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
| REQ-015 | Every exposed Supabase product table has RLS | Supabase/security | DESIGNED / NOT APPLIED | Schema/RLS plan + guarded SQL draft |
| REQ-016 | Broker/service credentials remain server-only | Security | VERIFIED DESIGN | Env contract, threat model, ADR; runtime implementation later |
| REQ-017 | Versioned legal documents and consent evidence | Compliance/privacy | DESIGNED | Core schema draft + legal requirements |
| REQ-018 | Expert regulatory identity/eligibility is represented explicitly | India-first compliance | DESIGNED | Core schema draft; final rules pending counsel |
| REQ-019 | Qualified review of SEBI operating model before launch | Regulatory research | BLOCKED EXTERNAL | GitHub issue #6 |
| REQ-020 | Production broker approval/contract and capability matrix | External integration | BLOCKED EXTERNAL | GitHub issue #7 |
| REQ-021 | Market-data rights documented before platform redistribution | Regulatory/commercial | BLOCKED EXTERNAL | Third-party inventory / issue #7 |
| REQ-022 | DPDP/privacy controls mapped to actual collected data | India privacy | IN PROGRESS | Privacy/data retention/data-classification specs; final implementation later |
| REQ-023 | Accessible user-facing web product | Master/NFR | VERIFIED SPEC | WCAG 2.2 AA target; Gate 6 evidence later |
| REQ-024 | Responsive mobile/tablet/desktop/wide QA | Master | VERIFIED SPEC / LIVE BLOCKED | Browser/device matrix; final live QA awaits Vercel access |
| REQ-025 | Performance budgets and production measurement | Master/NFR | VERIFIED SPEC | Performance requirements; production evidence later |
| REQ-026 | SEO stays disabled until launch/legal readiness | Integrity/SEO | IMPLEMENTED CONTROL | noindex baseline + SEO spec |
| REQ-027 | Structured operational/security/audit logging with redaction | Security/ops | VERIFIED SPEC | Logging requirements; implementation later |
| REQ-028 | GitHub CI is deterministic and secret/change-control aware | Master | VERIFIED IMPLEMENTED | `npm ci`, secret scan, product/change gates, build/runtime smoke |
| REQ-029 | Supabase migrations are reviewed before production application | Master/security | VERIFIED IMPLEMENTED CONTROL | drafts-only CI gate; database remains untouched |
| REQ-030 | Backup/recovery/incident/rollback/release/live acceptance are documented | Master | VERIFIED SPEC | `docs/07-operations/` |
| REQ-031 | Vercel is sole canonical deployment platform; Cloudflare excluded | User decision | VERIFIED | Deployment/DNS ADR/docs |
| REQ-032 | Gmail is human/business ops only until transactional provider is selected | Architecture decision | VERIFIED CONTROL | Email/service inventory |
| REQ-033 | Real production must be browser/console/network/screenshot verified | Master | BLOCKED EXTERNAL | Vercel integration team-scope 403, issue #2/#7 |
| REQ-034 | Master 50-document documentation set exists before full coding | Master | VERIFIED STRUCTURE | Documentation completeness matrix; final handover remains intentional skeleton |
| REQ-035 | Product scoring must expose evidence/risk dimensions and avoid unsupported guaranteed probability | Trust/product | VERIFIED SPEC | Analytics Scoring Spec |
| REQ-036 | Official legal pages are versioned and match real operating model | Master/compliance | REQUIREMENTS COMPLETE / COPY BLOCKED | Legal page requirements; final counsel/entity/provider facts pending |

## Traceability rule
Implementation commits must reference the requirement/ADR/issue they satisfy. A requirement moves to VERIFIED IMPLEMENTED only after source, tests and appropriate runtime/live evidence exist; specification alone is not implementation.