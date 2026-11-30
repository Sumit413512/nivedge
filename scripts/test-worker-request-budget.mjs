import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkEdgeRequestBudget,
  requestBudgetClass
} from "../worker-request-budget.mjs";

const request = (
  path,
  method = "GET",
  headers = { "CF-Connecting-IP": "192.0.2.1" },
  host = "nivedge.example"
) => new Request("https://" + host + path, { method, headers });

const binding = (success) => ({
  limit: async () => ({ success })
});

test("classifies private development API reads and selected mutation roots", () => {
  assert.equal(
    requestBudgetClass(request("/api/development/paper/history")),
    "read"
  );
  assert.equal(
    requestBudgetClass(
      request("/api/development/profile", "POST")
    ),
    "write"
  );

  for (const path of [
    "/development/consent",
    "/development/security",
    "/register",
    "/sign-in",
    "/account",
    "/paper-trades"
  ]) {
    assert.equal(
      requestBudgetClass(request(path, "POST")),
      "write"
    );
  }

  for (const path of [
    "/healthz",
    "/paper-trades",
    "/trader",
    "/research",
    "/_next/static/app.js",
    "/sign-in"
  ]) {
    assert.equal(requestBudgetClass(request(path)), null);
  }
});

test("uses only Cloudflare client identity and separates host/read/write keys", async () => {
  const calls = [];
  const env = {
    NIVEDGE_EDGE_ABUSE_ENABLED: "true",
    NIVEDGE_READ_BUDGET: {
      async limit({ key }) {
        calls.push(["read", key]);
        return { success: true };
      }
    },
    NIVEDGE_WRITE_BUDGET: {
      async limit({ key }) {
        calls.push(["write", key]);
        return { success: true };
      }
    }
  };

  assert.equal(
    await checkEdgeRequestBudget(
      request(
        "/api/development/profile",
        "GET",
        {
          "CF-Connecting-IP": "192.0.2.1",
          "X-Forwarded-For": "198.51.100.2"
        }
      ),
      env
    ),
    null
  );
  assert.equal(
    await checkEdgeRequestBudget(
      request("/api/development/profile", "POST"),
      env
    ),
    null
  );
  assert.equal(
    await checkEdgeRequestBudget(
      request(
        "/api/development/profile",
        "GET",
        { "CF-Connecting-IP": "2001:DB8::1" },
        "preview.example"
      ),
      env
    ),
    null
  );

  assert.deepEqual(calls, [
    [
      "read",
      "nivedge:nivedge.example:read:192.0.2.1"
    ],
    [
      "write",
      "nivedge:nivedge.example:write:192.0.2.1"
    ],
    [
      "read",
      "nivedge:preview.example:read:2001:db8::1"
    ]
  ]);
});

test("denies exhaustion and fails closed on active-control uncertainty", async () => {
  const req = request("/api/development/profile");
  const active = (extra = {}) => ({
    NIVEDGE_EDGE_ABUSE_ENABLED: "true",
    ...extra
  });

  const exhausted = await checkEdgeRequestBudget(
    req,
    active({ NIVEDGE_READ_BUDGET: binding(false) })
  );
  assert.equal(exhausted.status, 429);
  assert.equal(exhausted.headers.get("retry-after"), "60");
  assert.match(
    exhausted.headers.get("cache-control") ?? "",
    /private/
  );
  assert.deepEqual(await exhausted.json(), {
    error: "rate_limited"
  });

  for (const env of [
    {},
    {
      NIVEDGE_READ_BUDGET: binding(undefined)
    },
    {
      NIVEDGE_READ_BUDGET: {
        limit() {
          throw new Error("fixture");
        }
      }
    },
    {
      NIVEDGE_READ_BUDGET: {
        limit: () => new Promise(() => {})
      }
    }
  ]) {
    const response = await checkEdgeRequestBudget(
      req,
      active(env)
    );
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "5");
    assert.deepEqual(await response.json(), {
      error: "service_unavailable"
    });
  }

  for (const headers of [
    {},
    { "CF-Connecting-IP": "not-an-ip" },
    { "X-Forwarded-For": "192.0.2.1" }
  ]) {
    const response = await checkEdgeRequestBudget(
      request(
        "/api/development/profile",
        "GET",
        headers
      ),
      active()
    );
    assert.equal(response.status, 503);
  }
});

test("disabled control is inert and malformed activation fails closed", async () => {
  const req = request(
    "/api/development/%70rofile",
    "POST"
  );
  assert.equal(requestBudgetClass(req), "write");

  for (const env of [
    {},
    { NIVEDGE_EDGE_ABUSE_ENABLED: "false" }
  ]) {
    assert.equal(
      await checkEdgeRequestBudget(req, {
        ...env,
        NIVEDGE_WRITE_BUDGET: {
          limit() {
            throw new Error("must not call");
          }
        }
      }),
      null
    );
  }

  const malformed = await checkEdgeRequestBudget(req, {
    NIVEDGE_EDGE_ABUSE_ENABLED: "TRUE"
  });
  assert.equal(malformed.status, 503);

  assert.equal(
    await checkEdgeRequestBudget(
      request("/healthz"),
      {
        NIVEDGE_EDGE_ABUSE_ENABLED: "TRUE"
      }
    ),
    null
  );
});
