import { readFileSync } from "node:fs";

const status = readFileSync("PROJECT_STATUS.md", "utf8");
const productGate = readFileSync("docs/01-product/00_PRODUCT_DEFINITION_GATE.md", "utf8");

const authoritativePrefix =
  "Nivedge is an India-first, broker-connected trading intelligence and expert marketplace";

const checks = [
  {
    ok: status.includes(authoritativePrefix),
    message: "PROJECT_STATUS.md is missing the authoritative Nivedge product definition."
  },
  {
    ok: /Gate 0[^\n]*PASS/i.test(status),
    message: "PROJECT_STATUS.md must mark Gate 0 as PASS."
  },
  {
    ok: /Gate 1[^\n]*(IN PROGRESS|PASS)/i.test(status),
    message: "PROJECT_STATUS.md must expose an active Gate 1 or later accepted state."
  },
  {
    ok: productGate.includes(authoritativePrefix),
    message: "The product-definition gate document is missing the authoritative definition."
  },
  {
    ok: /Status:\s*\*\*RESOLVED/i.test(productGate),
    message: "The product-definition gate must be explicitly RESOLVED."
  }
];

for (const check of checks) {
  if (!check.ok) {
    console.error(check.message);
    process.exit(1);
  }
}

console.log("Authoritative product definition and Gate 0/1 state verified.");
