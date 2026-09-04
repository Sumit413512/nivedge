import { readFileSync } from "node:fs";

const status = readFileSync("PROJECT_STATUS.md", "utf8");
const productGate = readFileSync("docs/01-product/00_PRODUCT_DEFINITION_GATE.md", "utf8");

const authoritativeDefinition =
  "Nivedge is an India-first, broker-connected trading intelligence and expert marketplace that verifies real trade performance from broker execution data and enables traders to discover, compare, stress-test, paper-follow, and selectively execute evidence-backed trading opportunities through their own broker accounts.";

const checks = [
  {
    ok: productGate.includes(authoritativeDefinition),
    message: "The canonical product-definition document is missing the authoritative Nivedge definition."
  },
  {
    ok: /Status:\s*\*\*RESOLVED/i.test(productGate),
    message: "The product-definition gate must remain explicitly RESOLVED."
  },
  {
    ok: /Gate 0[^\n]*PASS/i.test(status),
    message: "PROJECT_STATUS.md must mark Gate 0 as PASS."
  },
  {
    ok: /Gate 1[^\n]*(CONDITIONAL PASS|PASS|IN PROGRESS)/i.test(status),
    message: "PROJECT_STATUS.md must retain the accepted Gate 1 state."
  },
  {
    ok: /Gate 2[^\n]*(PASS|IN PROGRESS)/i.test(status),
    message: "PROJECT_STATUS.md must retain the Gate 2 state once design work begins."
  }
];

for (const check of checks) {
  if (!check.ok) {
    console.error(check.message);
    process.exit(1);
  }
}

console.log("Canonical product definition and project gate progression verified.");
