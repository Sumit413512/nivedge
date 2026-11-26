import assert from "node:assert/strict";
import { test } from "node:test";
import { checkEdgeRequestBudget, requestBudgetClass } from "../worker-request-budget.mjs";

const req = (path, method = "GET", headers = { "CF-Connecting-IP": "192.0.2.1" }, host = "nivedge.example") =>
  new Request("https://" + host + path, { method, headers });
const binding = success => ({ limit: async () => ({ success }) });

test("classifies private reads and all non-read mutations, not public health or assets", () => {
  assert.equal(requestBudgetClass(req("/api/development/paper/history")), "read");
  assert.equal(requestBudgetClass(req("/api/development/profile", "POST")), "write");
  for (const path of ["/development/consent", "/development/security", "/sign-in", "/register", "/account"]) {
    assert.equal(requestBudgetClass(req(path, "POST")), "write");
  }
  for (const path of ["/healthz", "/paper-trades", "/development-other", "/_next/static/app.js", "/sign-in"]) {
    assert.equal(requestBudgetClass(req(path)), null);
  }
});

test("separates read, write and preview budget keys; never trusts forwarding header", async () => {
  const calls = [];
  const env = {
    NIVEDGE_EDGE_ABUSE_ENABLED: "true",
    NIVEDGE_READ_BUDGET: { limit: async ({key}) => { calls.push(["read", key]); return {success:true}; } },
    NIVEDGE_WRITE_BUDGET: { limit: async ({key}) => { calls.push(["write", key]); return {success:true}; } }
  };
  assert.equal(await checkEdgeRequestBudget(req("/api/development/profile","GET",{"CF-Connecting-IP":"192.0.2.1","X-Forwarded-For":"198.51.100.2"}),env),null);
  assert.equal(await checkEdgeRequestBudget(req("/api/development/profile","POST"),env),null);
  assert.equal(await checkEdgeRequestBudget(req("/api/development/profile","GET",{"CF-Connecting-IP":"2001:db8::1"},"preview.example"),env),null);
  assert.deepEqual(calls,[
    ["read","nivedge:nivedge.example:read:192.0.2.1"],
    ["write","nivedge:nivedge.example:write:192.0.2.1"],
    ["read","nivedge:preview.example:read:2001:db8::1"]
  ]);
});

test("denies exhausted, missing, malformed, throwing and stalled budget checks", async () => {
  const request = req("/api/development/profile");
  const enabled = env => ({ NIVEDGE_EDGE_ABUSE_ENABLED: "true", ...env });
  const denied = await checkEdgeRequestBudget(request,enabled({NIVEDGE_READ_BUDGET:binding(false)}));
  assert.equal(denied.status,429);
  assert.equal(denied.headers.get("retry-after"),"60");
  assert.equal(denied.headers.get("cache-control"),"private, no-store");
  for (const env of [{}, {NIVEDGE_READ_BUDGET:binding(undefined)}, {NIVEDGE_READ_BUDGET:{limit(){throw Error("fixture");}}}, {NIVEDGE_READ_BUDGET:{limit:()=>new Promise(()=>{})}}]) {
    const response = await checkEdgeRequestBudget(request,enabled(env));
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{error:"service_unavailable"});
  }
  for (const headers of [{},{"CF-Connecting-IP":"not-an-ip"},{"X-Forwarded-For":"192.0.2.1"}]) {
    assert.equal((await checkEdgeRequestBudget(req("/api/development/profile","GET",headers),enabled({}))).status,503);
  }
  assert.equal(await checkEdgeRequestBudget(req("/healthz"),{}),null);
});

test("disabled deployment is inert; malformed activation fails closed; encoded route stays scoped", async () => {
  const request = req("/api/development/%70rofile", "POST");
  assert.equal(requestBudgetClass(request), "write");
  for (const env of [{}, {NIVEDGE_EDGE_ABUSE_ENABLED:"false"}]) {
    assert.equal(await checkEdgeRequestBudget(request, {...env, NIVEDGE_WRITE_BUDGET:{limit(){throw Error("must not call");}}}), null);
  }
  assert.equal((await checkEdgeRequestBudget(request,{NIVEDGE_EDGE_ABUSE_ENABLED:"TRUE"})).status,503);
});
