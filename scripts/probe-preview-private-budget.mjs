import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const privatePath = "/api/development/profile";

/**
 * Preview Auth is intentionally not provisioned. With the edge budget
 * explicitly disabled, both a read and an invalid-origin mutation must still
 * reach the application's existing private-route boundary rather than being
 * blocked by an unprovisioned edge quota.
 */
export async function probePreviewPrivateBudget(
  origin,
  transport = fetch
) {
  assert.match(
    origin,
    /^https:\/\/[a-z0-9]+-nivedge\.jagtapsumit192005\.workers\.dev$/,
    "Only immutable NIVEDGE preview hosts are permitted."
  );

  for (const method of ["GET", "POST"]) {
    const response = await transport(
      new URL(privatePath, origin),
      {
        method,
        ...(method === "POST"
          ? {
              headers: {
                origin: "https://invalid.example",
                "content-type": "application/json"
              },
              body: "{}"
            }
          : {}),
        redirect: "error",
        cache: "no-store",
        credentials: "omit",
        signal: AbortSignal.timeout(15_000)
      }
    );

    assert.equal(
      response.status,
      404,
      method +
        ": preview private route must remain disabled and reachable while edge budgeting is inactive"
    );
    assert.match(
      response.headers.get("content-type") ?? "",
      /^application\/json(?:;|$)/i
    );
    assert.match(
      response.headers.get("cache-control") ?? "",
      /\bno-store\b/i
    );
    assert.match(
      response.headers.get("cache-control") ?? "",
      /\bprivate\b/i
    );
    assert.equal(
      response.headers.get("x-content-type-options"),
      "nosniff"
    );
    assert.deepEqual(await response.json(), {
      error: "not_found"
    });
  }

  return 2;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  console.log(
    "Preview private-route reachability with edge budget inactive passed:",
    await probePreviewPrivateBudget(process.argv[2])
  );
}
