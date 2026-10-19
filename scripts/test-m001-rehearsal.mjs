import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildHarness, DEVELOPMENT_REF } from "./m001-rehearsal.mjs";

const cases = JSON.parse(readFileSync("supabase/tests/m001_rls_cases.json", "utf8"));
const sql = buildHarness(cases, DEVELOPMENT_REF);
const match = sql.match(/jsonb_array_elements\('((?:[^']|'')*)'::jsonb\)/);
assert.ok(match, "executable case payload is present");
const steps = JSON.parse(match[1].replaceAll("''", "'"));
const matrix = steps.filter((s) => !s.id.startsWith("CONTROL-"));
assert.equal(matrix.length, 49, "each of five combined write cases executes all three verbs");
assert.equal(steps.length, 66, "matrix plus privileged and cross-organization controls");
assert.deepEqual([...new Set(matrix.map((s) => s.id))], cases.map((c) => c.id));
for (const item of cases) {
  const actual = matrix.filter((s) => s.id === item.id);
  assert.equal(actual.length, item.operation === "insert_update_delete" ? 3 : 1);
  assert.ok(actual.every((s) => s.role === (item.actor === "anon" ? "anon" : "authenticated")));
  assert.ok(actual.every((s) => s.state === "00000" ? s.rows === (item.expected === "allow" ? 1 : 0) : item.expected === "deny"));
}
assert.equal(matrix.find((s) => s.id === "CONS-DUPLICATE-INSERT").state, "23505", "duplicates must fail the actual uniqueness constraint");
assert.equal(matrix.find((s) => s.id === "PROF-CROSS-UPDATE").rows, 0, "RLS updates deny by affecting zero rows");
assert.ok(sql.trimEnd().endsWith("rollback;"));
assert.ok(!/\bcommit\s*;|security\s+definer|create\s+(?:or\s+replace\s+)?function/i.test(sql.replace(/^--.*$/gm, "")));
for (const target of [undefined, "", "production", "cnpsvfpcxbrygynihlxs", `${DEVELOPMENT_REF}x`]) assert.throws(() => buildHarness(cases, target), /restricted/);
assert.throws(() => buildHarness(cases.slice(1), DEVELOPMENT_REF), /39/);
assert.throws(() => buildHarness([...cases.slice(0, -1), cases[0]], DEVELOPMENT_REF), /unique/);
for (const mutation of [{ resource: "broker_orders" }, { actor: "postgres" }, { operation: "unsupported" }, { expected: "skip" }]) {
  const altered = cases.map((c, i) => i === 0 ? { ...c, ...mutation } : c);
  assert.throws(() => buildHarness(altered, DEVELOPMENT_REF));
}
console.log("M001 harness tests passed: 39 cases, 49 matrix assertions, 17 controls; wrong targets, missing cases and unsupported operations fail closed. Database execution is a separate step.");
