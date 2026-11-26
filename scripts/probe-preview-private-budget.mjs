import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const profile = "/api/development/profile";

/**
 * Verify disabled-preview reachability for both request classes, with no identity or valid mutation.
 * Preview auth is intentionally disabled. Both requests must reach the
 * application's existing 404 boundary while the edge budget is explicitly inactive.
 * This does not exhaust a real quota or demonstrate a strict global limit.
 */
export async function probePreviewPrivateBudget(origin, transport = fetch) {
  assert.match(origin, /^https:\/\/[a-z0-9]+-nivedge\.jagtapsumit192005\.workers\.dev$/, "Only immutable NIVEDGE preview hosts are permitted.");
  for (const method of ["GET", "POST"]) {
    const response = await transport(new URL(profile, origin), {
      method,
      ...(method === "POST" ? { headers: { origin: "https://invalid.example", "content-type": "application/json" }, body: "{}" } : {}),
      redirect: "error", cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(15000)
    });
    assert.equal(response.status, 404, method + ": private preview must remain disabled and reachable through its edge budget");
    assert.match(response.headers.get("content-type") ?? "", /^application\/json(?:;|$)/i);
    assert.match(response.headers.get("cache-control") ?? "", /\bno-store\b/i);
    assert.match(response.headers.get("cache-control") ?? "", /\bprivate\b/i);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(await response.json(), { error: "not_found" });
  }
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("Preview private route reachability (budget inactive) passed:", await probePreviewPrivateBudget(process.argv[2]));
}
