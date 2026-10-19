import { readFileSync } from "node:fs";

const cases = JSON.parse(readFileSync("supabase/tests/m001_rls_cases.json", "utf8"));
const doc = readFileSync("docs/09-testing/09_M001_RLS_TEST_MATRIX_V0_1.md", "utf8");

function assert(condition, message) {
  if (!condition) {
    console.error(`M001 RLS test-plan invariant failed: ${message}`);
    process.exit(1);
  }
}

assert(Array.isArray(cases) && cases.length >= 35, "matrix must retain a comprehensive positive/negative case set");
assert(new Set(cases.map((item) => item.id)).size === cases.length, "case IDs must be unique");
assert(cases.every((item) => ["allow", "deny"].includes(item.expected)), "every case must declare allow or deny");
assert(cases.some((item) => item.expected === "allow") && cases.some((item) => item.expected === "deny"), "matrix must test both success and denial paths");

for (const resource of [
  "profiles",
  "organization_memberships",
  "organizations",
  "expert_profiles",
  "regulatory_registrations",
  "terms_versions",
  "user_consents"
]) {
  const resourceCases = cases.filter((item) => item.resource === resource);
  assert(resourceCases.length >= 3, `${resource} needs positive/negative coverage`);
  assert(resourceCases.some((item) => item.expected === "deny"), `${resource} must retain at least one denial test`);
}

for (const id of [
  "PROF-CROSS-READ",
  "PROF-CROSS-UPDATE",
  "MEM-CROSS-READ",
  "ORG-NONMEMBER-READ",
  "EXP-NONMEMBER-READ",
  "REG-NONMEMBER-READ",
  "TERMS-ANON-DRAFT",
  "TERMS-ANON-FUTURE",
  "CONS-CROSS-INSERT",
  "CONS-DRAFT-INSERT",
  "CONS-FUTURE-INSERT",
  "CONS-OWNER-UPDATE",
  "CONS-OWNER-DELETE"
]) {
  const testCase = cases.find((item) => item.id === id);
  assert(testCase?.expected === "deny", `critical negative case ${id} must remain deny`);
}

assert(/EXECUTED IN DEDICATED DEVELOPMENT/.test(doc), "matrix must identify its verified non-production execution boundary");
assert(/13_M001_DATABASE_REHEARSAL_2026-10-19\.md/.test(doc), "execution claims must link to database evidence");
assert(/Production remains untouched/.test(doc), "test specification must preserve production safety boundary");

console.log(`M001 RLS test-plan checks passed: ${cases.length} cases cover all seven M001 resources with critical negative paths intact.`);
