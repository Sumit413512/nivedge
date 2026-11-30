import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  correlateWorkerRequest,
  isSafeWorkerCorrelationId,
  workerCorrelationHeaderName
} from "../worker-correlation.mjs";
import { secureWorkerResponse } from "../worker-response-security.mjs";

const header = workerCorrelationHeaderName();
const fixedId = "123e4567-e89b-42d3-a456-426614174000";
const secondId = "223e4567-e89b-42d3-a456-426614174000";

assert.equal(header, "X-NIVEDGE-Correlation-ID");
assert.equal(isSafeWorkerCorrelationId(fixedId), true);
for (const invalid of [
  "",
  "client-value",
  "123e4567-e89b-12d3-a456-426614174000",
  "123e4567-e89b-42d3-c456-426614174000",
  "123e4567-e89b-42d3-a456-42661417400",
  "123e4567-e89b-42d3-a456-426614174000-extra"
]) {
  assert.equal(isSafeWorkerCorrelationId(invalid), false, invalid);
}

const original = new Request("https://nivedge.example/api/development/paper", {
  method: "POST",
  headers: {
    [header]: "client-controlled-value",
    authorization: "Bearer fixture-secret",
    cookie: "session=fixture-secret",
    "content-type": "application/json"
  },
  body: JSON.stringify({ note: "private fixture body" })
});

const correlated = correlateWorkerRequest(original, () => fixedId);
assert.equal(correlated.correlationId, fixedId);
assert.equal(correlated.request.headers.get(header), fixedId);
assert.equal(
  correlated.request.headers.get("authorization"),
  "Bearer fixture-secret",
  "Correlation wrapper must preserve routing/auth headers without logging them."
);
assert.equal(
  correlated.request.headers.get("cookie"),
  "session=fixture-secret",
  "Correlation wrapper must preserve cookies without logging them."
);
assert.deepEqual(
  await correlated.request.clone().json(),
  { note: "private fixture body" },
  "Correlation wrapper must preserve the request body for downstream handling."
);

const response = secureWorkerResponse(
  correlated.request,
  Response.json({ error: "authentication_required" }, { status: 401 }),
  correlated.correlationId
);
assert.equal(response.status, 401);
assert.equal(response.headers.get(header), fixedId);
assert.equal(response.headers.get("cache-control"), "private, no-store");

const next = correlateWorkerRequest(
  new Request("https://nivedge.example/healthz", {
    headers: { [header]: fixedId }
  }),
  () => secondId
);
assert.equal(
  next.request.headers.get(header),
  secondId,
  "Each edge request must receive a new server-owned correlation identity."
);
assert.notEqual(
  next.request.headers.get(header),
  fixedId,
  "Caller-supplied correlation IDs must never control the internal request identity."
);

assert.throws(
  () =>
    correlateWorkerRequest(
      new Request("https://nivedge.example/"),
      () => "not-a-safe-id"
    ),
  /invalid value/i
);
assert.throws(
  () =>
    secureWorkerResponse(
      new Request("https://nivedge.example/"),
      new Response("ok"),
      "not-a-safe-id"
    ),
  /Invalid Worker correlation ID/
);

const source = readFileSync("worker-correlation.mjs", "utf8");
for (const forbidden of [
  "console.",
  '.get("authorization")',
  ".get('authorization')",
  '.get("cookie")',
  ".get('cookie')",
  "request.body",
  "request.text(",
  "request.json("
]) {
  assert(
    !source.toLowerCase().includes(forbidden.toLowerCase()),
    `Correlation boundary must not inspect or log sensitive request material: ${forbidden}`
  );
}

console.log(
  "Worker correlation tests passed: server-owned UUID identity, client overwrite, request preservation, response propagation, invalid-ID rejection and no sensitive request logging verified."
);
