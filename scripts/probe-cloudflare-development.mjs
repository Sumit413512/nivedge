import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

// No credentials, cookies, external origins, or production targets are accepted.
const stableOrigin = "https://nivedge.jagtapsumit192005.workers.dev";
const publicPaths = ["/", "/markets/crypto", "/trader", "/brokers", "/options", "/paper-trades", "/security"];
const privatePaths = ["/api/development/profile", "/api/development/paper",
  "/api/development/paper/history", "/api/development/paper/portfolio", "/api/development/publication-evidence"];
const correlationPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function probeDevelopment(origin, transport = fetch) {
  assert.equal(origin, stableOrigin, "Only the dedicated stable development target is permitted.");
  let checks = 0;
  const correlations=new Set();
  async function request(path, init = {}) {
    const response = await transport(new URL(path, origin), {
      ...init, redirect: "error", cache: "no-store", credentials: "omit",
      signal: AbortSignal.timeout(15_000)
    });
    const correlation=response.headers.get("x-nivedge-correlation-id")??"";
    assert.match(correlation,correlationPattern,path+": missing/invalid correlation id");
    assert.ok(!correlations.has(correlation),path+": correlation id must be unique per request");
    correlations.add(correlation);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff", path + ": missing nosniff");
    assert.equal(response.headers.get("x-frame-options"), "DENY", path + ": missing frame protection");
    assert.match(response.headers.get("content-security-policy")??"",/frame-ancestors 'none'/,path+": containment CSP");
    assert.equal(response.headers.get("x-permitted-cross-domain-policies"),"none");
    return response;
  }
  function noStore(response, path, isPrivate = false) {
    const directives = (response.headers.get("cache-control") ?? "").toLowerCase().split(",").map(x => x.trim());
    assert.ok(directives.includes("no-store"), path + ": cache must be disabled");
    if (isPrivate) {
      assert.ok(directives.includes("private"), path + ": private response required");
      assert.ok((response.headers.get("vary") ?? "").toLowerCase().split(",").map(x => x.trim()).includes("cookie"),
        path + ": missing cookie variance");
    }
  }
  async function json(response, path, expectedStatus, expected, isPrivate = false) {
    assert.equal(response.status, expectedStatus, path + ": unexpected HTTP status");
    assert.match(response.headers.get("content-type") ?? "", /^application\/json(?:;|$)/i, path + ": expected JSON");
    noStore(response, path, isPrivate);
    assert.deepEqual(await response.json(), expected, path + ": unexpected response body");
    checks++;
  }
  await json(await request("/healthz"), "/healthz", 200, {status: "ok", service: "nivedge-web"});
  for (const path of publicPaths) {
    const response = await request(path);
    try {
      assert.equal(response.status, 200, path + ": expected page");
      assert.match(response.headers.get("content-type") ?? "", /^text\/html(?:;|$)/i, path + ": expected HTML");
      if (path === "/") {
        const html = await response.text();
        assert.ok(html.includes('id="paper-example-title"'), "Stable homepage must render the paper plan");
        assert.ok(html.includes('aria-label="Market coverage status"') &&
          html.includes("Indian broker quotes remain connection-gated"),
          "Stable homepage must render market availability and the Indian quote boundary");
        assert.ok(html.includes("/nivedge-logo.jpg") && html.includes("Open Markets"),
          "Stable homepage must render the approved NIVEDGE wordmark and Markets entry");
      }
      if(path==="/paper-trades")noStore(response,path,true);
      checks++;
    } finally {
      if (!response.bodyUsed) await response.body?.cancel();
    }
  }
  for (const path of privatePaths) {
    await json(await request(path), path, 401, {error: "authentication_required"}, true);
  }
  // Deliberately invalid origin, empty command: the server must deny before any mutation.
  const path = "/api/development/paper";
  await json(await request(path, {method: "POST", headers: {
    origin: "https://invalid.example", "content-type": "application/json"
  }, body: "{}"}), path + " foreign-origin POST", 403, {error: "origin_denied"}, true);
  return checks;
}

export async function testProbeDevelopment() {
  const headers = {"x-content-type-options": "nosniff", "x-frame-options": "DENY","content-security-policy":"base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'","x-permitted-cross-domain-policies":"none"};
  let requests = 0;
  function fixture(url, init) {
    requests++;
    const correlation=`00000000-0000-4000-8000-${String(requests).padStart(12,"0")}`;
    assert.equal(url.origin, stableOrigin);
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.equal(init.headers?.authorization, undefined);
    assert.ok(init.signal instanceof AbortSignal);
    if (url.pathname === "/healthz") return Response.json({status: "ok", service: "nivedge-web"},
      {headers: {...headers, "x-nivedge-correlation-id":correlation, "cache-control": "no-store"}});
    if (publicPaths.includes(url.pathname)) return new Response(url.pathname === "/"
      ? [
        '<html><h2 id="paper-example-title">Plan risk preview</h2>',
        '<p>Daily ECB FX references are active; Indian broker quotes remain connection-gated.</p>',
        '<div role="table" aria-label="Market coverage status"></div>',
        '<a href="/markets">Open Markets</a><img src="/nivedge-logo.jpg"></html>'
      ].join("")
      : "<html></html>",
      {headers: {...headers, "x-nivedge-correlation-id":correlation, "content-type": "text/html", ...(url.pathname==="/paper-trades"?{"cache-control":"private, no-store",vary:"Cookie"}:{})}});
    const post = init.method === "POST";
    if (post) assert.equal(init.headers.origin, "https://invalid.example");
    return Response.json({error: post ? "origin_denied" : "authentication_required"},
      {status: post ? 403 : 401, headers: {...headers, "x-nivedge-correlation-id":correlation, "cache-control": "private, no-store", vary: "Cookie"}});
  }
  assert.equal(await probeDevelopment(stableOrigin, fixture), 14);
  assert.equal(requests, 14);
  await assert.rejects(probeDevelopment("https://example.com", fixture), /dedicated stable/);
  assert.equal(requests, 14);
  await assert.rejects(probeDevelopment(stableOrigin, async (url, init) => {
    const response = fixture(url, init);
    if (url.pathname !== "/") return response;
    const html = (await response.text()).replace("Indian broker quotes remain connection-gated", "");
    return new Response(html, { headers: response.headers });
  }), /market availability and the Indian quote boundary/);
  for (const [name, override] of [
    ["missing security header", () => Response.json({status: "ok", service: "nivedge-web"})],
    ["wrong health body", () => Response.json({status: "ok", service: "wrong"}, {headers: {...headers, "cache-control": "no-store"}})],
    ["private cache regression", (url, init) => url.pathname === privatePaths[0]
      ? Response.json({error: "authentication_required"}, {status: 401, headers: {...headers, "cache-control": "public", vary: "Cookie"}}) : fixture(url, init)],
    ["unexpected anonymous success", (url, init) => url.pathname === privatePaths[0]
      ? Response.json({status: "ok"}, {headers: {...headers, "cache-control": "private, no-store", vary: "Cookie"}}) : fixture(url, init)],
    ["origin bypass", (url, init) => init.method === "POST"
      ? Response.json({error: "authentication_required"}, {status: 401, headers: {...headers, "cache-control": "private, no-store", vary: "Cookie"}}) : fixture(url, init)]
  ]) {
    await assert.rejects(probeDevelopment(stableOrigin, override), undefined, name);
  }
  console.log("Stable development probe fixture tests passed (14 success checks and seven rejection scenarios).");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--self-test") await testProbeDevelopment();
  else console.log("Stable development health, page, privacy and origin probes passed:", await probeDevelopment(process.argv[2]));
}
