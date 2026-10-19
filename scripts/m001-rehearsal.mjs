import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const DEVELOPMENT_REF = "pnnnujpxugsuiqmcatcz";
export const tables = ["profiles", "organizations", "organization_memberships", "expert_profiles", "regulatory_registrations", "terms_versions", "user_consents"];
const uuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const q = (value) => `'${String(value).replaceAll("'", "''")}'`;
const [owner, other, newOwner, org, otherOrg, expert, otherExpert, registration, otherRegistration, active, nextActive, draft, future, consent] = Array.from({ length: 14 }, (_, i) => uuid(i + 1));
const ids = { profiles: owner, organizations: org, expert_profiles: expert, regulatory_registrations: registration, terms_versions: active, user_consents: consent };
const where = (table) => table === "organization_memberships" ? `organization_id = ${q(org)}` : `id = ${q(ids[table])}`;
const count = (table, predicate = where(table)) => `select count(*)::integer from public.${table} where ${predicate}`;
const change = (sql) => `with changed as (${sql} returning 1) select count(*)::integer from changed`;

const fixtures = `
insert into auth.users (id, aud, role) values
  (${q(owner)}, 'authenticated', 'authenticated'), (${q(other)}, 'authenticated', 'authenticated'), (${q(newOwner)}, 'authenticated', 'authenticated');
insert into public.profiles (id, display_name) values (${q(owner)}, 'Owner fixture'), (${q(other)}, 'Other fixture');
insert into public.organizations (id, kind, legal_name, slug, created_by) values
  (${q(org)}, 'other', 'M001 fixture A', 'm001-fixture-a', ${q(owner)}),
  (${q(otherOrg)}, 'other', 'M001 fixture B', 'm001-fixture-b', ${q(other)});
insert into public.organization_memberships (organization_id, user_id, role) values
  (${q(org)}, ${q(owner)}, 'member'), (${q(otherOrg)}, ${q(other)}, 'member');
insert into public.expert_profiles (id, organization_id, public_name) values
  (${q(expert)}, ${q(org)}, 'Fixture A'), (${q(otherExpert)}, ${q(otherOrg)}, 'Fixture B');
insert into public.regulatory_registrations (id, expert_profile_id, registration_type, registration_number, registered_legal_name) values
  (${q(registration)}, ${q(expert)}, 'other_permitted', 'M001-TEST-A', 'Fixture A'),
  (${q(otherRegistration)}, ${q(otherExpert)}, 'other_permitted', 'M001-TEST-B', 'Fixture B');
insert into public.terms_versions (id, document_type, version, status, content_sha256, effective_at) values
  (${q(active)}, 'terms_of_use', 'm001-current', 'active', repeat('a', 64), now() - interval '1 day'),
  (${q(nextActive)}, 'privacy_notice', 'm001-current', 'active', repeat('b', 64), now() - interval '1 day'),
  (${q(draft)}, 'terms_of_use', 'm001-draft', 'draft', repeat('c', 64), null),
  (${q(future)}, 'terms_of_use', 'm001-future', 'active', repeat('d', 64), now() + interval '1 day');
insert into public.user_consents (id, user_id, terms_version_id) values (${q(consent)}, ${q(owner)}, ${q(active)});
`;

function statements(item) {
  const table = item.resource;
  const permission = (sql) => ({ sql, state: "42501", rows: null });
  const rows = (sql, n) => ({ sql, state: "00000", rows: n });
  if (item.operation.startsWith("select")) {
    const term = item.operation === "select_draft" ? draft : item.operation === "select_future_active" ? future : active;
    const sql = count(table, table === "terms_versions" ? `id = ${q(term)}` : where(table));
    return [item.actor === "anon" && table !== "terms_versions" ? permission(sql) : rows(sql, item.expected === "allow" ? 1 : 0)];
  }
  if (item.operation === "insert_update_delete") {
    const inserts = {
      organization_memberships: `(organization_id, user_id, role) values (${q(org)}, ${q(other)}, 'member')`,
      organizations: `(kind, legal_name, slug, created_by) values ('other', 'Denied fixture', 'm001-denied', ${q(owner)})`,
      expert_profiles: `(organization_id, public_name) values (${q(org)}, 'Denied fixture')`,
      regulatory_registrations: `(expert_profile_id, registration_type, registration_number, registered_legal_name) values (${q(expert)}, 'other_permitted', 'M001-DENIED', 'Denied fixture')`,
      terms_versions: `(document_type, version, content_sha256) values ('terms_of_use', 'm001-denied', repeat('e',64))`
    };
    const updates = { organization_memberships: "role = 'expert_admin'", organizations: "legal_name = 'Denied'", expert_profiles: "public_name = 'Denied'", regulatory_registrations: "status = 'active'", terms_versions: "status = 'retired'" };
    if (!inserts[table]) throw new Error(`Unsupported write resource: ${table}`);
    return [`insert into public.${table} ${inserts[table]}`, `update public.${table} set ${updates[table]} where ${where(table)}`, `delete from public.${table} where ${where(table)}`].map((sql) => permission(change(sql)));
  }
  if (table === "profiles") {
    if (item.operation === "insert") {
      const sql = change(`insert into public.profiles (id, display_name) values (${q(newOwner)}, 'Inserted fixture')`);
      return [item.expected === "allow" ? rows(sql, 1) : permission(sql)];
    }
    if (item.operation === "update_display_name") return [rows(change(`update public.profiles set display_name = 'Updated fixture' where id = ${q(owner)}`), item.expected === "allow" ? 1 : 0)];
    if (item.operation === "delete") return [permission(change(`delete from public.profiles where id = ${q(owner)}`))];
  }
  if (table === "user_consents") {
    if (item.operation === "update") return [permission(change(`update public.user_consents set accepted_via = 'web' where id = ${q(consent)}`))];
    if (item.operation === "delete") return [permission(change(`delete from public.user_consents where id = ${q(consent)}`))];
    const terms = { insert_active_effective: nextActive, insert_for_other_user: nextActive, insert_draft_terms: draft, insert_future_terms: future, insert_duplicate_terms: active };
    if (terms[item.operation]) return [{ sql: change(`insert into public.user_consents (user_id, terms_version_id, accepted_via) values (${q(owner)}, ${q(terms[item.operation])}, 'web')`), state: item.expected === "allow" ? "00000" : item.operation === "insert_duplicate_terms" ? "23505" : "42501", rows: item.expected === "allow" ? 1 : null }];
  }
  throw new Error(`Unimplemented M001 case: ${item.id}`);
}

export function buildHarness(cases, projectRef) {
  if (projectRef !== DEVELOPMENT_REF) throw new Error("M001 rehearsal is restricted to the dedicated NIVEDGE Development project.");
  if (cases.length !== 39 || new Set(cases.map((c) => c.id)).size !== 39) throw new Error("Expected exactly 39 unique M001 cases.");
  const steps = cases.flatMap((item) => {
    if (!tables.includes(item.resource) || !["allow", "deny"].includes(item.expected) || !["anon", "owner", "cross_user", "authenticated", "organization_member", "authenticated_nonmember"].includes(item.actor)) throw new Error(`Invalid case: ${item.id}`);
    const role = item.actor === "anon" ? "anon" : "authenticated";
    const uid = item.actor === "anon" ? null : item.actor === "cross_user" || item.actor === "authenticated_nonmember" ? other : item.id === "PROF-OWNER-INSERT" ? newOwner : owner;
    return statements(item).map((step, i) => ({ ...step, id: item.id, subtest: i + 1, role, uid }));
  });
  // Unfiltered controls prove that membership in B cannot reveal A (and vice versa).
  const controls = tables.map((table) => ({ id: `CONTROL-SERVICE-${table}`, subtest: 1, role: "service_role", uid: null, sql: count(table, "true"), rows: table === "terms_versions" ? 4 : table === "user_consents" ? 1 : 2, state: "00000" }));
  for (const [uid, label] of [[owner, "OWNER"], [other, "OTHER"]]) {
    for (const table of tables.filter((t) => t !== "terms_versions" && t !== "user_consents")) controls.push({ id: `CONTROL-${label}-${table}`, subtest: 1, role: "authenticated", uid, sql: count(table, "true"), rows: 1, state: "00000" });
  }
  const all = [...steps, ...controls];
  return `-- Generated M001 rehearsal; target ${projectRef}; never send to another project.
-- No helpers or SECURITY DEFINER functions: every query executes as the asserted API role.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '5s';
${fixtures}
do $m001$
declare
  entry_role text := current_user;
  item jsonb;
  actual integer;
  observed_state text;
  results jsonb := '[]'::jsonb;
begin
  for item in select value from jsonb_array_elements(${q(JSON.stringify(all))}::jsonb) loop
    begin
      execute format('set local role %I', item->>'role');
      perform set_config('request.jwt.claim.sub', coalesce(item->>'uid', ''), true);
      perform set_config('request.jwt.claims', jsonb_build_object('sub', item->'uid', 'role', item->>'role')::text, true);
      if current_user <> item->>'role' or auth.uid() is distinct from (item->>'uid')::uuid then
        raise exception 'M001 role/identity mismatch for %', item->>'id';
      end if;
      actual := null;
      observed_state := '00000';
      begin
        execute item->>'sql' into actual;
      exception when others then
        get stacked diagnostics observed_state = returned_sqlstate;
      end;
      if observed_state <> item->>'state' or (observed_state = '00000' and actual is distinct from (item->>'rows')::integer) then
        raise exception 'M001 case % subtest % failed: expected state % rows %, observed state % rows %', item->>'id', item->>'subtest', item->>'state', item->>'rows', observed_state, actual;
      end if;
      execute format('set local role %I', entry_role);
      results := results || jsonb_build_array(jsonb_build_object('id', item->>'id', 'subtest', (item->>'subtest')::integer, 'role', item->>'role', 'sqlstate', observed_state, 'rows', actual, 'passed', true));
      -- Roll back even successful writes before the next case; PL/pgSQL variables survive.
      raise exception using errcode = 'ZX001', message = 'm001_case_rollback';
    exception when sqlstate 'ZX001' then null;
    end;
  end loop;
  if jsonb_array_length(results) <> ${all.length} then raise exception 'M001 incomplete execution'; end if;
  perform set_config('nivedge.m001_results', results::text, true);
end;
$m001$;
select jsonb_build_object('cases', 39, 'matrix_assertions', ${steps.length}, 'control_assertions', ${controls.length}, 'passed', true, 'results', current_setting('nivedge.m001_results')::jsonb) as m001_rehearsal;
rollback;
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [projectRef, output, ...extra] = process.argv.slice(2);
  if (!output || extra.length) throw new Error("Usage: node scripts/m001-rehearsal.mjs <development-project-ref> <output.sql>");
  const cases = JSON.parse(readFileSync("supabase/tests/m001_rls_cases.json", "utf8"));
  const sql = buildHarness(cases, projectRef);
  writeFileSync(output, sql);
  console.log(`Generated rollback-only M001 harness for ${projectRef}: ${cases.length} cases. No network or database changes performed.`);
}
