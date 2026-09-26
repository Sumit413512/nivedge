import { readFileSync } from "node:fs";

function read(path) { return readFileSync(path, "utf8"); }
function assert(condition, message) {
  if (!condition) {
    console.error(`Design component invariant failed: ${message}`);
    process.exit(1);
  }
}

const evidenceTag = read("src/components/evidence/evidence-tag.tsx");
const metric = read("src/components/evidence/metric-with-methodology.tsx");
const risk = read("src/components/evidence/risk-block.tsx");
const orderStatus = read("src/components/evidence/broker-order-status.tsx");
const opportunityHeader = read("src/components/workflows/opportunity-header.tsx");
const brokerCard = read("src/components/workflows/broker-connection-card.tsx");
const executionTicket = read("src/components/workflows/execution-intent-ticket.tsx");
const consentGate = read("src/components/workflows/consent-gate.tsx");
const registration = read("src/components/trust/registration-identity.tsx");
const coverage = read("src/components/trust/evidence-coverage.tsx");
const stress = read("src/components/trust/stress-scenario-table.tsx");
const compliance = read("src/components/trust/compliance-status-panel.tsx");
const audit = read("src/components/trust/audit-event-timeline.tsx");
const expertsPage = read("src/app/experts/page.tsx");
const opportunitiesPage = read("src/app/opportunities/page.tsx");
const publicReadModel = read("src/modules/marketplace/public-read-model.ts");
const homePage = read("src/app/page.tsx");
const siteFooter = read("src/components/site-footer.tsx");

for (const label of ["Broker reconciled", "Regulatory verification", "Paper evidence", "Simulation / backtest", "Insufficient evidence"]) {
  assert(evidenceTag.includes(label), `EvidenceTag missing qualified label: ${label}`);
}
assert(!/["'`]Verified["'`]/.test(evidenceTag), "EvidenceTag must never render an unqualified generic Verified label.");
assert(metric.includes('"N/A"') && /Insufficient evidence/.test(metric), "Metric must expose N/A/insufficient-evidence state.");
assert(metric.includes("calculationVersion") && metric.includes("methodologyHref"), "Metric must preserve calculation version and methodology linkage.");
assert(risk.includes("Freshness warning") && risk.includes("Simulated scenario"), "RiskBlock must distinguish freshness and simulated scenario context.");
assert(orderStatus.includes("unknown_reconciling") && orderStatus.includes("Unknown — reconciling with broker"), "Order status must preserve unknown/reconciling as distinct state.");
assert(orderStatus.includes('role="status"') && orderStatus.includes('aria-live="polite"'), "Order status must announce authoritative state changes accessibly.");

assert(opportunityHeader.includes("immutable version") && opportunityHeader.includes("EvidenceTag"), "Opportunity header must expose immutable version and evidence context.");
assert(brokerCard.includes("maskedAccountLabel") && !/credential|password|token/i.test(brokerCard), "Broker card must show masked account metadata without credential surfaces.");
assert(executionTicket.includes("no automatic submission") && executionTicket.includes("this ticket does not submit an order"), "Execution ticket must retain a non-submitting review boundary.");
for (const guard of ["capability", "opportunity/order-draft version", "TOTP", "explicit confirmation"]) {
  assert(executionTicket.includes(guard), `Execution ticket missing final submission guard: ${guard}`);
}
assert(consentGate.includes('type="checkbox"') && consentGate.includes("required"), "Consent gate must require an explicit checkbox.");
assert(!/defaultChecked|checked=\{true\}/.test(consentGate), "Consent must never be pre-checked.");
assert(consentGate.includes("exact legal-document version"), "Consent gate must bind evidence to exact legal version.");

assert(registration.includes("PublicationPermissionStatus") && registration.includes("lastVerifiedAt"), "Registration identity must expose publication permission and verification timing.");
assert(coverage.includes("Observed records, not a quality score") && coverage.includes("Missing records are not converted into a positive metric"), "Coverage must not masquerade as a quality score.");
assert(coverage.includes('role="img"') && coverage.includes("aria-label"), "Coverage visualization must have a textual equivalent.");
assert(stress.includes("Simulation") && stress.includes("not broker executions or live performance"), "Stress table must label every result as simulation.");
assert(!/internalNotes|internal_notes/.test(compliance), "Public compliance panel must not accept internal review notes.");
assert(compliance.includes("separately authorized internal surface"), "Compliance component must preserve internal/public separation rationale.");
for (const field of ["actorLabel", "action", "resourceLabel", "timestamp"]) {
  assert(audit.includes(field), `Audit timeline missing required event field ${field}.`);
}
assert(audit.includes("<time") && audit.includes("dateTime="), "Audit event timestamps must use semantic time markup.");

assert(expertsPage.includes("EvidenceTag"), "Experts directory must use qualified evidence language rather than inventing badges.");
for (const kind of ["regulatory", "broker", "paper", "simulation", "insufficient"]) {
  assert(expertsPage.includes(`kind=\"${kind}\"`), `Experts directory evidence legend missing ${kind}.`);
}
assert(expertsPage.includes("No expert profiles are published in this controlled directory state."), "Experts directory must preserve an explicit controlled empty state until eligible records exist.");
assert(expertsPage.includes("These are admission controls, not ranking signals and not investment recommendations."), "Experts directory must distinguish admission controls from ranking/advice.");

assert(opportunitiesPage.includes("createPublicMarketplaceReadModel"), "Opportunity feed must consume the controlled marketplace read-model boundary.");
assert(opportunitiesPage.includes("await readModel.listOpportunities()"), "Opportunity feed must derive visible records from composed repository output rather than hard-coded calls.");
assert(publicReadModel.includes("InMemoryPublishedOpportunityRepository") && publicReadModel.includes("All repositories are empty by default"), "Preview marketplace read model must bottom out in empty controlled repositories.");
assert(opportunitiesPage.includes("No published opportunities are available in the controlled read model."), "Opportunity feed must preserve a controlled empty state when there are no eligible records.");
assert(opportunitiesPage.includes("Publishing an opportunity does not create, queue or submit a broker order."), "Opportunity publication must stay separate from execution.");
assert(opportunitiesPage.includes("capability authorization") && opportunitiesPage.includes("explicit user confirmation"), "Opportunity screen must explain final live-execution authorization boundaries.");

assert(!homePage.includes("Evidence before execution"), "Homepage must not reuse the prohibited cross-project signature phrase.");
assert(!siteFooter.includes("Evidence before execution"), "Shared site footer must not reuse the prohibited cross-project signature phrase.");
assert(homePage.includes("Inspect the evidence, risk and execution context behind each opportunity."), "Homepage must retain the current Nivedge-specific descriptive hero statement.");

const combined = [evidenceTag, metric, risk, orderStatus, opportunityHeader, brokerCard, executionTicket, consentGate, registration, coverage, stress, compliance, audit, expertsPage, opportunitiesPage, homePage, siteFooter].join("\n");
for (const banned of [/guaranteed return/i, /risk[- ]?free/i, /sure[- ]?shot/i, /SEBI verified/i]) {
  assert(!banned.test(combined), `Component source contains prohibited unsupported claim ${banned}.`);
}

console.log("Design component checks passed: evidence, methodology, risk, registration, coverage, stress, compliance, audit, consent, execution and controlled marketplace page semantics are intact.");
