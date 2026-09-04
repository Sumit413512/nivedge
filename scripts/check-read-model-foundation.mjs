import { readFileSync } from "node:fs";

function read(path) { return readFileSync(path, "utf8"); }
function assert(condition, message) { if (!condition) { console.error(message); process.exit(1); } }

const experts = read("src/modules/experts/in-memory-repository.ts");
const expertContract = read("src/modules/experts/repository.ts");
const opportunities = read("src/modules/opportunities/in-memory-repository.ts");
const evidence = read("src/modules/evidence/in-memory-repository.ts");
const market = read("src/modules/marketplace/read-model.ts");
const composition = read("src/modules/marketplace/public-read-model.ts");
const expertRoute = read("src/app/experts/[slug]/page.tsx");
const opportunityRoute = read("src/app/opportunities/[versionId]/page.tsx");
const stressRoute = read("src/app/opportunities/[versionId]/stress/page.tsx");

assert(/experts:\s*readonly PublicExpertSummary\[\]\s*=\s*\[\]/.test(experts), "Expert fixture repository must remain empty by default.");
assert(/versions:\s*readonly OpportunityVersionRef\[\]\s*=\s*\[\]/.test(opportunities), "Opportunity fixture repository must remain empty by default.");
assert(/records:\s*readonly EvidenceFixtureRecord\[\]\s*=\s*\[\]/.test(evidence), "Evidence fixture repository must remain empty by default.");
assert(!/Math\.random|Date\.now/.test(experts + opportunities + evidence), "Repository fixtures must be deterministic.");
assert(!/verified\s*:\s*true|guaranteed|fabricated/i.test(experts + opportunities + evidence), "Fixture repositories must not synthesize trust claims.");
assert(experts.includes('publicationPermission === "enabled"') && experts.includes('regulatoryIdentity.status === "active"'), "Public expert repository must filter publication permission and regulatory eligibility.");
assert(expertContract.includes("findApprovedPublicExpertBySlug") && expertContract.includes("regulatoryIdentity"), "Expert public projection must support slug lookup and qualified regulatory identity.");
assert(/does not rank, score, verify, publish, or\s*\n \* execute anything/i.test(market), "Marketplace read model must remain read-only and non-authoritative.");
assert(market.includes("findExpertBySlug") && market.includes("findOpportunityVersion"), "Marketplace read model must expose fail-closed detail projections.");
assert(composition.includes("All repositories are empty by default"), "Preview marketplace composition must remain explicitly empty by default.");
for (const route of [expertRoute, opportunityRoute, stressRoute]) {
  assert(route.includes("notFound()"), "Dynamic marketplace routes must fail closed when approved repository records are missing.");
}
assert(opportunityRoute.includes("Disabled at this gate") && opportunityRoute.includes("explicit user confirmation"), "Opportunity detail must not expose live execution as active.");
assert(stressRoute.includes("rows={[]}") && stressRoute.includes("rather than manufacturing example results"), "Stress Lab preview must not synthesize scenario outputs.");

console.log("Read-model foundation checks passed: fixtures are empty-by-default, eligibility-filtered, fail-closed, deterministic, and non-authoritative.");
