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

for (const label of ["Broker reconciled", "Regulatory verification", "Paper evidence", "Simulation / backtest", "Insufficient evidence"]) {
  assert(evidenceTag.includes(label), `EvidenceTag missing qualified label: ${label}`);
}
assert(!/["'`]Verified["'`]/.test(evidenceTag), "EvidenceTag must never render an unqualified generic Verified label.");
assert(metric.includes('"N/A"') && /Insufficient evidence/.test(metric), "Metric must expose N/A/insufficient-evidence state.");
assert(metric.includes("calculationVersion") && metric.includes("methodologyHref"), "Metric must preserve calculation version and methodology linkage.");
assert(risk.includes("Freshness warning") && risk.includes("Simulated scenario"), "RiskBlock must distinguish freshness and simulated scenario context.");
assert(orderStatus.includes("unknown_reconciling") && orderStatus.includes("Unknown — reconciling with broker"), "Order status must preserve unknown/reconciling as distinct state.");
assert(orderStatus.includes('role="status"') && orderStatus.includes('aria-live="polite"'), "Order status must announce authoritative state changes accessibly.");

const combined = evidenceTag + metric + risk + orderStatus;
for (const banned of [/guaranteed return/i, /risk[- ]?free/i, /sure[- ]?shot/i, /SEBI verified/i]) {
  assert(!banned.test(combined), `Component source contains prohibited unsupported claim ${banned}.`);
}

console.log("Design component checks passed: evidence qualification, methodology, risk context, accessible status and claim controls are intact.");
