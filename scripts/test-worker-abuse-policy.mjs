import assert from "node:assert/strict";
import { test } from "node:test";
import { privateMutationScope, privateMutationAbuseResponse } from "../worker-abuse-policy.mjs";
import { secureWorkerResponse } from "../worker-response-security.mjs";

const request = (path, method = "POST", headers = { "cf-connecting-ip": "192.0.2.1" }) =>
  new Request("https://fixture.example" + path, { method, headers });
const enabled = limit => ({ NIVEDGE_EDGE_ABUSE_ENABLED: "true", NIVEDGE_PRIVATE_MUTATION_LIMIT: { limit } });

test("scope includes only known mutation routes, ignores query and trailing slash", () => {
  assert.equal(privateMutationScope(request("/api/development/profile/?x=1")), "profile");
  assert.equal(privateMutationScope(request("/api/development/%70aper")), "paper");
  assert.equal(privateMutationScope(request("/api/development/paper", "GET")), null);
  assert.equal(privateMutationScope(request("/api/development/paper-extra")), null);
  assert.equal(privateMutationScope(request("/api/development/%zz")), null);
  assert.equal(privateMutationScope(request("/sign-in")), null);
});

test("disabled mode is inert and enabled mode isolates route keys", async () => {
  const keys = [];
  const limit = async ({ key }) => { keys.push(key); return { success: true }; };
  assert.equal(await privateMutationAbuseResponse(request("/api/development/paper"), {}), null);
  assert.equal(await privateMutationAbuseResponse(request("/api/development/paper", "GET"), enabled(limit)), null);
  assert.equal(await privateMutationAbuseResponse(request("/api/development/paper"), enabled(limit)), null);
  assert.equal(await privateMutationAbuseResponse(request("/api/development/profile"), enabled(limit)), null);
  assert.deepEqual(keys, ["nivedge:dev:paper:192.0.2.1", "nivedge:dev:profile:192.0.2.1"]);
});

test("denial is private, carries retry guidance and retains response security", async () => {
  const req = request("/api/development/paper");
  const response = secureWorkerResponse(req, await privateMutationAbuseResponse(req, enabled(async () => ({ success: false }))));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(await response.json(), { error: "rate_limited" });
});

test("enabled mode fails closed on missing, invalid or stalled dependencies", async () => {
  const req = request("/api/development/paper");
  for (const env of [{ NIVEDGE_EDGE_ABUSE_ENABLED: "true" }, enabled(async () => { throw Error("fixture"); }), enabled(async () => ({})), enabled(() => new Promise(() => {}))]) {
    const response = await privateMutationAbuseResponse(req, env);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await response.json(), { error: "service_unavailable" });
  }
  const spoof = request("/api/development/paper", "POST", { "x-forwarded-for": "192.0.2.1" });
  assert.equal((await privateMutationAbuseResponse(spoof, enabled(async () => ({ success: true })))).status, 503);
});
