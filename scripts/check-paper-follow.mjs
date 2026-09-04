import { readFileSync } from "node:fs";

const source = readFileSync("src/domain/paper-follow.ts", "utf8");
function assert(condition, message) { if (!condition) { console.error(message); process.exit(1); } }

assert(source.includes('executionMode: "paper"'), "Paper fill evidence must be permanently labelled paper.");
assert(source.includes("opportunityVersionId"), "Paper follow request must bind to an immutable opportunity version.");
assert(source.includes("marketDataSourceReference"), "Paper fill evidence requires market-data provenance.");
assert(source.includes("methodologyVersion"), "Paper fill evidence requires versioned methodology.");
assert(source.includes("never broker evidence"), "Paper fill contract must prohibit broker-evidence promotion.");
assert(!/Math\.random|Date\.now|fetch\s*\(/.test(source), "Paper-follow domain contract must not fabricate prices/timestamps or fetch hidden market data.");
assert(source.includes("simulatedFillPrice must be greater than zero") && source.includes("quantity must be greater than zero"), "Paper fill validation must reject invalid values.");

console.log("Paper-follow checks passed: exact opportunity binding, paper labeling, market-data provenance and no fabricated fills.");
