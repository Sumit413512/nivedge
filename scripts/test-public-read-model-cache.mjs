import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");

const cacheModule = read("src/modules/marketplace/public-read-model-cache.ts");
const factory = read("src/modules/marketplace/public-read-model.ts");
const experts = read("src/app/experts/page.tsx");
const expertDetail = read("src/app/experts/[slug]/page.tsx");
const opportunities = read("src/app/opportunities/page.tsx");
const opportunityDetail = read("src/app/opportunities/[versionId]/page.tsx");
const stress = read("src/app/opportunities/[versionId]/stress/page.tsx");
const research = read("src/app/research/page.tsx");

assert.match(cacheModule, /import "server-only";/);
assert.match(cacheModule, /import \{ cache \} from "react";/);
assert.ok(!/unstable_cache|next\/cache/.test(cacheModule),
  "Public marketplace reads must use request-scoped React cache, not persistent cross-request caching.");

for (const name of [
  "listPublicExperts",
  "findPublicExpertBySlug",
  "listPublicOpportunities",
  "findPublicOpportunityVersion"
]) {
  assert.match(cacheModule, new RegExp(`export const ${name} = cache\\(`),
    `${name} must remain request-memoized.`);
}

assert.match(factory, /All repositories are empty by default/);
assert.ok(!/cookies\(|headers\(|auth|session|broker/i.test(cacheModule),
  "Request cache module must not acquire private/auth/broker context.");

assert.match(experts, /listPublicExperts\(\)/);
assert.match(opportunities, /listPublicOpportunities\(\)/);
assert.match(research, /listPublicOpportunities\(\)[\s\S]*listPublicExperts\(\)/);

assert.equal(
  (expertDetail.match(/findPublicExpertBySlug\(slug\)/g) ?? []).length,
  2,
  "Expert metadata and page must share the exact cached slug lookup."
);
assert.equal(
  (opportunityDetail.match(/findPublicOpportunityVersion\(versionId\)/g) ?? []).length,
  2,
  "Opportunity metadata and page must share the exact cached version lookup."
);
assert.match(stress, /findPublicOpportunityVersion\(versionId\)/);

for (const route of [experts, expertDetail, opportunities, opportunityDetail, stress, research]) {
  assert.ok(!route.includes("createPublicMarketplaceReadModel"),
    "Public routes must consume the request-cached composition instead of rebuilding it directly.");
}

console.log("Public marketplace request-cache checks passed: public-only reads are request-scoped and metadata/page lookups are deduplicated without persistent caching.");
