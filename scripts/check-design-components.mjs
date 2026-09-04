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

const combined = evidenceTag + metric + risk + orderStatus + opportunityHeader + brokerCard + executionTicket + consentGate;
for (const banned of [/guaranteed return/i, /risk[- ]?free/i, /sure[- ]?shot/i, /SEBI verified/i]) {
  assert(!banned.test(combined), `Component source contains prohibited unsupported claim ${banned}.`);
}

console.log("Design component checks passed: evidence, methodology, risk, broker metadata, consent and non-automatic execution controls are intact.");
