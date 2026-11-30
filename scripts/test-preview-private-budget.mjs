import assert from "node:assert/strict";
import { test } from "node:test";
import {
  probePreviewPrivateBudget
} from "./probe-preview-private-budget.mjs";

const origin =
  "https://abc123-nivedge.jagtapsumit192005.workers.dev";
const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff"
};
const notFound = () =>
  Response.json(
    { error: "not_found" },
    { status: 404, headers }
  );

test("probes only anonymous GET and invalid-origin POST", async () => {
  const methods = [];

  assert.equal(
    await probePreviewPrivateBudget(
      origin,
      async (url, init) => {
        assert.equal(url.origin, origin);
        assert.equal(
          url.pathname,
          "/api/development/profile"
        );
        assert.equal(init.credentials, "omit");
        assert.equal(init.redirect, "error");
        assert.equal(
          init.headers?.authorization,
          undefined
        );
        assert.ok(init.signal instanceof AbortSignal);

        if (init.method === "POST") {
          assert.equal(
            init.headers.origin,
            "https://invalid.example"
          );
          assert.equal(init.body, "{}");
        } else {
          assert.equal(init.body, undefined);
        }

        methods.push(init.method);
        return notFound();
      }
    ),
    2
  );

  assert.deepEqual(methods, ["GET", "POST"]);
});

test("rejects external and stable hosts before transport", async () => {
  for (const target of [
    "https://example.com",
    "https://nivedge.jagtapsumit192005.workers.dev"
  ]) {
    let calls = 0;
    await assert.rejects(
      probePreviewPrivateBudget(
        target,
        async () => {
          calls++;
          return notFound();
        }
      ),
      /immutable/
    );
    assert.equal(calls, 0);
  }
});

test("rejects unexpected success, edge denial and cache regression", async () => {
  for (const response of [
    () =>
      Response.json({}, { status: 200, headers }),
    () =>
      Response.json(
        { error: "service_unavailable" },
        { status: 503, headers }
      ),
    () =>
      Response.json(
        { error: "rate_limited" },
        { status: 429, headers }
      ),
    () =>
      Response.json(
        { error: "not_found" },
        {
          status: 404,
          headers: {
            ...headers,
            "cache-control": "public"
          }
        }
      ),
    () =>
      Response.json(
        { error: "unexpected" },
        { status: 404, headers }
      )
  ]) {
    await assert.rejects(
      probePreviewPrivateBudget(origin, response)
    );
  }
});
