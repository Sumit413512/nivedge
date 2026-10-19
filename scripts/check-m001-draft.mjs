import { readFileSync } from "node:fs";

const path = "supabase/drafts/001_core_identity_compliance.sql";
const sql = readFileSync(path, "utf8");
const normalized = sql.replace(/\s+/g, " ").toLowerCase();

function assert(condition, message) {
  if (!condition) {
    console.error(`M001 draft invariant failed: ${message}`);
    process.exit(1);
  }
}

assert(sql.includes("DRAFT SQL") && sql.includes("NOT AN EXECUTABLE MIGRATION"), "draft-only header must remain present");
assert(/^\s*--[\s\S]*?\bbegin\s*;/i.test(sql), "draft must open an explicit transaction");
assert(/commit\s*;\s*$/i.test(sql), "draft must end with COMMIT so rehearsal semantics remain explicit");

const expectedTables = [
  "expert_profiles",
  "organization_memberships",
  "organizations",
  "profiles",
  "regulatory_registrations",
  "terms_versions",
  "user_consents"
].sort();
const createdTables = [...sql.matchAll(/create\s+table\s+public\.([a-z0-9_]+)/gi)]
  .map((match) => match[1].toLowerCase())
  .sort();
assert(JSON.stringify(createdTables) === JSON.stringify(expectedTables), `table scope changed: ${createdTables.join(", ")}`);

for (const table of expectedTables) {
  assert(new RegExp(`alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`, "i").test(sql), `${table} must enable RLS`);
  const revokeIndex = normalized.indexOf(`revoke all on public.${table} from anon, authenticated`);
  assert(revokeIndex >= 0, `${table} must revoke ambient anon/authenticated privileges before explicit grants`);
}

assert(/revoke\s+all\s+on\s+schema\s+private\s+from\s+anon\s*,\s*authenticated/i.test(sql), "private schema must remain inaccessible to API roles");
assert(!/security\s+definer/i.test(sql), "M001 must not introduce SECURITY DEFINER helpers without a separate review");
assert(/revoke\s+all\s+on\s+public\.profiles,[\s\S]*?public\.user_consents\s+from\s+service_role/i.test(sql), "service-role ambient ALL grants must be replaced before explicit DML grants");
assert(/create index organizations_created_by_idx on public\.organizations\(created_by\)/i.test(sql), "organization creator foreign key must have a covering index");
assert(!/create index (?:expert_profiles_organization_id_idx|user_consents_user_id_idx)/i.test(sql), "unique-key prefixes already cover these redundant indexes");

const anonGrants = [...sql.matchAll(/grant\s+([^;]+?)\s+on\s+public\.([a-z0-9_]+)\s+to\s+anon/gi)];
assert(anonGrants.length === 1 && anonGrants[0][2].toLowerCase() === "terms_versions", "anonymous access must remain limited to active legal-version reads");
assert(/create\s+policy\s+terms_versions_select_active[\s\S]*?status\s*=\s*'active'[\s\S]*?effective_at\s*<=\s*now\(\)/i.test(sql), "anonymous terms policy must require active/effective legal versions");

assert(/grant\s+insert\s*\(\s*id\s*,\s*display_name\s*\)\s+on\s+public\.profiles\s+to\s+authenticated/i.test(sql), "profile insert must remain column-limited");
assert(/grant\s+update\s*\(\s*display_name\s*\)\s+on\s+public\.profiles\s+to\s+authenticated/i.test(sql), "profile update must remain column-limited");
assert(/create\s+policy\s+profiles_(?:select|insert|update)_own/i.test(sql), "owner profile policies must remain present");
assert(!/grant\s+delete\s+on\s+public\.[^;]+\s+to\s+authenticated/i.test(sql), "authenticated users must not receive direct DELETE grants in M001");

assert(/grant\s+insert\s*\(\s*user_id\s*,\s*terms_version_id\s*,\s*accepted_via\s*\)\s+on\s+public\.user_consents\s+to\s+authenticated/i.test(sql), "consent insert must remain column-limited");
assert(/create\s+policy\s+user_consents_insert_own_active[\s\S]*?auth\.uid\(\)[\s\S]*?terms\.status\s*=\s*'active'[\s\S]*?terms\.effective_at\s*<=\s*now\(\)/i.test(sql), "consent insert must bind owner identity to an active/effective legal version");
assert(!/create\s+policy\s+[^\n;]*user_consents[^\n;]*\s+for\s+(update|delete)/i.test(sql), "consent evidence must remain immutable to normal API roles");

for (const forbidden of ["broker_connections", "broker_orders", "broker_trades", "broker_fills", "execution_intents", "execution_confirmations", "opportunities", "opportunity_versions", "performance_claims"]) {
  assert(!new RegExp(`create\\s+table\\s+(?:public\\.)?${forbidden}`, "i").test(sql), `forbidden later-tranche table ${forbidden} must not enter M001`);
}

assert(/comment\s+on\s+table\s+public\.regulatory_registrations[\s\S]*?do not expose as the public expert directory/i.test(sql), "internal regulatory source must retain the public-projection warning");

console.log("M001 draft invariants passed: exact tranche scope, RLS, least privilege, consent immutability and public/private separation are intact.");
