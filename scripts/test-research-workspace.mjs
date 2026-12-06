import { readFileSync } from "node:fs";

const assert = (condition, message) => { if (!condition) throw new Error(message); };
const page = readFileSync("src/app/research/page.tsx", "utf8");
const styles = readFileSync("src/app/research/research-page.module.css", "utf8");
const publicReadModel = readFileSync("src/modules/marketplace/public-read-model.ts", "utf8");
const publicReadModelCache = readFileSync("src/modules/marketplace/public-read-model-cache.ts", "utf8");
const navigation = readFileSync("src/modules/marketplace/research-navigation.ts", "utf8");

for (const text of ["Evidence before conviction.", "Published trade ideas", "Evidence as of", "Method version", "Source reference", "Known limitation", "Compare two saved versions", "Experts behind published research"]) {
  assert(page.includes(text), `Research workspace is missing ${text}.`);
}
assert(page.includes("listPublicOpportunities()") && page.includes("listPublicExperts()") &&
  publicReadModelCache.includes("createPublicMarketplaceReadModel") &&
  publicReadModel.includes("InMemoryPublishedOpportunityRepository"),
  "Research must reuse the request-cached controlled eligible marketplace read model.");
assert(page.includes("No published trade ideas are available right now.") && page.includes("will not insert sample calls") && page.includes("Missing evidence stays missing"),
  "Research must expose honest empty and missing-evidence states.");
assert(page.includes("researchPaperPlanHref(opportunity, { brokerInstrument, symbol, expiry, strike, optionSide })") &&
  navigation.includes("versionId") && navigation.includes('query.set("idea"') && navigation.includes('query.set("broker"'),
  "Eligible published versions must retain identity and validated option or broker instrument context when entering paper planning.");
assert(page.includes('role="region" aria-label="Trade idea comparison"') && styles.includes("overflow-x: auto") && styles.includes("min-width: 720px"),
  "Comparison must stay aligned inside a contained mobile scroll region.");
for (const forbidden of ["sample return", "guaranteed", "sure-shot", "fetch(", "createClient(", "supabase."]) {
  assert(!page.toLowerCase().includes(forbidden.toLowerCase()), `Research workspace contains unsafe or unsupported behavior: ${forbidden}`);
}

console.log("Research workspace tests passed: eligible read models, evidence fields, missing states, comparison containment and paper-plan context verified.");
