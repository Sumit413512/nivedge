import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(path, "utf8");
}

function assert(condition, message) {
  if (!condition) {
    console.error(message);
    process.exit(1);
  }
}

const experts = read("src/modules/experts/in-memory-repository.ts");
const opportunities = read("src/modules/opportunities/in-memory-repository.ts");
const evidence = read("src/modules/evidence/in-memory-repository.ts");
const market = read("src/modules/marketplace/read-model.ts");

assert(/experts:\s*readonly PublicExpertSummary\[\]\s*=\s*\[\]/.test(experts), "Expert fixture repository must remain empty by default.");
assert(/versions:\s*readonly OpportunityVersionRef\[\]\s*=\s*\[\]/.test(opportunities), "Opportunity fixture repository must remain empty by default.");
assert(/records:\s*readonly EvidenceFixtureRecord\[\]\s*=\s*\[\]/.test(evidence), "Evidence fixture repository must remain empty by default.");
assert(!/Math\.random|Date\.now/.test(experts + opportunities + evidence), "Repository fixtures must be deterministic.");
assert(!/verified\s*:\s*true|guaranteed|fabricated/i.test(experts + opportunities + evidence), "Fixture repositories must not synthesize trust claims.");
assert(/does not rank, score, verify, publish, or\s*\n \* execute anything/i.test(market), "Marketplace read model must remain read-only and non-authoritative.");

console.log("Read-model foundation checks passed: fixtures are empty-by-default, deterministic, and non-authoritative.");
