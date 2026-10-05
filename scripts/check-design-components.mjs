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
const paperTradeDetail = read("src/components/paper-trading/paper-trade-detail-view.tsx");
const paperTradeDetailStyles = read("src/components/paper-trading/paper-trade-detail-view.module.css");
const paperPortfolio = read("src/components/paper-trading/paper-portfolio-view.tsx");
const paperPortfolioStyles = read("src/components/paper-trading/paper-portfolio-view.module.css");
const expertsPage = read("src/app/experts/page.tsx");
const opportunitiesPage = read("src/app/opportunities/page.tsx");
const publicReadModel = read("src/modules/marketplace/public-read-model.ts");
const homePage = read("src/app/page.tsx");
const siteFooter = read("src/components/site-footer.tsx");

for (const label of ["Broker record", "Registration checked", "Paper trade", "What-if test", "Not enough records"]) {
  assert(evidenceTag.includes(label), `EvidenceTag missing clear user label: ${label}`);
}
assert(!/["'`]Verified["'`]/.test(evidenceTag), "EvidenceTag must never render an unqualified generic Verified label.");
assert(metric.includes('"N/A"') && metric.includes("Not enough data to show this number."), "Metric must expose a clear unavailable-data state.");
assert(metric.includes("calculationVersion") && metric.includes("methodologyHref"), "Metric must preserve calculation version and methodology linkage.");
assert(risk.includes("Data warning") && risk.includes("What-if test"), "RiskBlock must distinguish stale-data and what-if-test context in simple language.");
assert(orderStatus.includes("unknown_reconciling") && orderStatus.includes("Checking with broker"), "Order status must preserve the unknown/rechecking state with clear user language.");
assert(orderStatus.includes('role="status"') && orderStatus.includes('aria-live="polite"'), "Order status must announce authoritative state changes accessibly.");

assert(opportunityHeader.includes("saved version") && opportunityHeader.includes("EvidenceTag"), "Trade idea header must expose its saved version and record status.");
assert(brokerCard.includes("maskedAccountLabel") && !/credential|password|token/i.test(brokerCard), "Broker card must show masked account metadata without credential surfaces.");
assert(executionTicket.includes("nothing sent yet") && executionTicket.includes("this screen does not place the order"), "Live order review must clearly say that nothing has been sent.");
for (const guard of ["broker access", "current trade details", "fresh account security", "your confirmation"]) {
  assert(executionTicket.includes(guard), `Live order review missing final safety check: ${guard}`);
}
assert(consentGate.includes('type="checkbox"') && consentGate.includes("required"), "Consent gate must require an explicit checkbox.");
assert(!/defaultChecked|checked=\{true\}/.test(consentGate), "Consent must never be pre-checked.");
assert(consentGate.includes("saved with this document version"), "Consent gate must bind acceptance to the exact legal version.");

assert(registration.includes("PublicationPermissionStatus") && registration.includes("lastVerifiedAt"), "Registration identity must expose publication permission and verification timing.");
assert(coverage.includes("How much history is available") && coverage.includes("Missing records are shown as missing"), "Record coverage must stay clear without turning missing history into a positive result.");
assert(coverage.includes('role="img"') && coverage.includes("aria-label"), "Coverage visualization must have a textual equivalent.");
assert(stress.includes("What-if Test") && stress.includes("not broker trades or live P&amp;L"), "What-if table must clearly separate tests from live trading.");
assert(!/internalNotes|internal_notes/.test(compliance), "Public compliance panel must not accept internal review notes.");
assert(compliance.includes("separately authorized internal surface"), "Compliance component must preserve internal/public separation rationale.");
for (const field of ["actorLabel", "action", "resourceLabel", "timestamp"]) {
  assert(audit.includes(field), `Audit timeline missing required event field ${field}.`);
}
assert(audit.includes("<time") && audit.includes("dateTime="), "Audit event timestamps must use semantic time markup.");

assert(paperTradeDetail.includes("Trade Details") && paperTradeDetail.includes("Original Setup") && paperTradeDetail.includes("Journal"), "Paper Trade detail view must keep the plan/result, original setup and journal hierarchy.");
assert(paperTradeDetail.includes("PAPER / SIMULATED — NO BROKER EXECUTION"), "Paper Trade detail view must preserve the exact paper-only boundary.");
assert(paperTradeDetail.includes("Current P&L") || paperTradeDetail.includes("pnlLabel"), "Paper Trade detail view must expose the P&L slot without fabricating a value.");
assert(paperTradeDetailStyles.includes("@media (max-width: 760px)"), "Paper Trade detail view must preserve a dedicated mobile layout.");
assert(!/Evidence passport|Expert provenance|Decision intelligence|Opportunity engine|Request failed/i.test(paperTradeDetail), "Paper Trade detail view must not expose jargon or raw failure text.");

assert(paperPortfolio.includes("Positions & History") && paperPortfolio.includes("Current paper positions") && paperPortfolio.includes("Paper trade history"), "Paper portfolio must use familiar positions/history hierarchy.");
assert(paperPortfolio.includes("PAPER / SIMULATED — NO BROKER EXECUTION"), "Paper portfolio must preserve the exact paper-only boundary.");
assert(paperPortfolio.includes("Current P&L is incomplete."), "Paper portfolio must visibly explain incomplete fresh-market P&L.");
assert(paperPortfolioStyles.includes("@media (max-width: 760px)"), "Paper portfolio must preserve a dedicated mobile layout.");
assert(paperPortfolioStyles.includes('.table td:nth-child(4)::before { content: "Net P&L"; }'), "Paper portfolio closed-trade table must transform into labelled mobile cards.");
assert(!/Evidence passport|Expert provenance|Decision intelligence|Opportunity engine|Request failed/i.test(paperPortfolio), "Paper portfolio must not expose jargon or raw failure text.");

assert(expertsPage.includes("EvidenceTag"), "Experts directory must use clear record labels rather than inventing badges.");
for (const kind of ["regulatory", "broker", "paper", "simulation", "insufficient"]) {
  assert(expertsPage.includes(`kind=\"${kind}\"`), `Experts directory evidence legend missing ${kind}.`);
}
assert(expertsPage.includes("No expert profiles are available right now."), "Experts directory must preserve a clear empty state until eligible records exist.");
assert(expertsPage.includes("These checks do not rank experts and do not promise profit."), "Experts directory must distinguish checks from ranking/advice.");

assert(opportunitiesPage.includes("createPublicMarketplaceReadModel"), "Opportunity feed must consume the controlled marketplace read-model boundary.");
assert(opportunitiesPage.includes("await readModel.listOpportunities()"), "Opportunity feed must derive visible records from composed repository output rather than hard-coded calls.");
assert(publicReadModel.includes("InMemoryPublishedOpportunityRepository") && publicReadModel.includes("All repositories are empty by default"), "Preview marketplace read model must bottom out in empty controlled repositories.");
assert(opportunitiesPage.includes("No trade ideas are available right now."), "Trade Ideas feed must preserve a clear empty state when there are no eligible records.");
assert(opportunitiesPage.includes("Opening a trade idea never places an order."), "Trade idea viewing must stay separate from execution.");
assert(opportunitiesPage.includes("supported broker") && opportunitiesPage.includes("your confirmation"), "Trade Ideas screen must explain the final live-execution authorization boundaries.");

assert(!homePage.includes("Evidence before execution"), "Homepage must not reuse the prohibited cross-project signature phrase.");
assert(!siteFooter.includes("Evidence before execution"), "Shared site footer must not reuse the prohibited cross-project signature phrase.");
assert(homePage.includes("Trade options with a cleaner, simpler screen."), "Homepage must retain the current NIVEDGE options-first descriptive hero statement.");

const combined = [evidenceTag, metric, risk, orderStatus, opportunityHeader, brokerCard, executionTicket, consentGate, registration, coverage, stress, compliance, audit, paperTradeDetail, paperPortfolio, expertsPage, opportunitiesPage, homePage, siteFooter].join("\n");
for (const banned of [/guaranteed return/i, /risk[- ]?free/i, /sure[- ]?shot/i, /SEBI verified/i]) {
  assert(!banned.test(combined), `Component source contains prohibited unsupported claim ${banned}.`);
}

console.log("Design component checks passed: simple trader language, risk, registration, record coverage, paper-trade detail/portfolio, what-if testing, consent, execution safety and controlled marketplace semantics are intact.");
