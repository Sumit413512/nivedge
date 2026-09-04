# Nivedge Privacy / Data Retention Architecture — v0.1

Status: architecture baseline; final schedule requires legal/regulatory sign-off.

## Principles
- collect only data needed for a defined product/security/compliance purpose;
- distinguish user-private brokerage data from public expert/research data;
- keep connector secrets separate from ordinary application records;
- record notice/terms versions and consent evidence where required;
- support rights/request workflows without deleting records subject to valid legal/regulatory retention or legal hold;
- never use trading/order history for unrelated marketing by default.

## Data inventory categories
### Identity/account
Auth identifier, profile, security/session state.

### Broker connection
Provider, non-secret status/capabilities; separate encrypted token/secret material.

### Trading evidence
Orders, trades, fills, positions where synchronized, attribution/evidence metadata.

### Research/expert
Expert regulatory identity, disclosures, research/opportunity versions, evidence/performance records.

### Product behavior
Watchlists, comparisons, stress runs, paper follows, execution intents/journal.

### Legal/compliance
Terms/consents, complaints, incidents, regulatory review records, audit events.

### Technical/security
Request IDs, security events, limited operational logs/metrics.

## Retention architecture
Exact periods remain policy-driven per record class.

- Broker secrets: retain only while connection is active/required; revoke/delete promptly after disconnect subject to incident/legal hold.
- Raw broker execution evidence: retention tied to product evidence, dispute and applicable regulated-record obligations; not deleted solely because a user hides it in UI.
- Derived metrics: retain with calculation/evidence lineage for reproducibility while relevant.
- Consent/terms evidence: preserve historical acceptance/version evidence according to legal requirement.
- Security logs: architecture must support the applicable CERT-In 180-day rolling log-retention requirement in India and any longer regulated requirement without logging secrets.
- Support/complaint/incident records: retention follows dispute/regulatory policy.
- Marketing preference data: delete/stop processing when no longer required for preference/suppression obligations.

## Deletion/request workflow
1. authenticate requester;
2. identify data categories/linked broker evidence;
3. classify deletable versus retention-required records;
4. disconnect/revoke broker secrets when appropriate;
5. delete/anonymize eligible records;
6. retain minimum legally required/audit-held records with restricted access;
7. record request/outcome without unnecessarily retaining deleted content.

## Data export
User export must not leak:
- other users' information;
- broker access tokens;
- internal compliance/security notes not legally disclosable;
- provider secrets.

## Environment separation
- production data never copied into preview/dev casually;
- use synthetic fixtures for development;
- if production-like debugging data is necessary, define approved redaction/minimization workflow.

## Open legal work
- final DPDP notices/lawful-purpose/consent analysis;
- Data Fiduciary / Significant Data Fiduciary assessment if applicable;
- rights/contact/grievance process;
- processor/vendor contracts;
- cross-border data flows;
- SEBI/RA/broker record-retention overlay;
- CSCRF/data-localization controls if applicable to final regulated entity.
