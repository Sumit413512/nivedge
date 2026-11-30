import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkWorkerMaintenance,
  isMaintenanceMutation
} from "../worker-maintenance.mjs";

function request(path, method = "GET") {
  return new Request("https://nivedge.example" + path, { method });
}

test("classifies only unsafe private-route methods as maintenance mutations", () => {
  for (const path of [
    "/api/development/profile",
    "/development/consent",
    "/register",
    "/sign-in",
    "/account",
    "/settings",
    "/broker",
    "/paper",
    "/paper-trades",
    "/execution",
    "/expert",
    "/admin"
  ]) {
    assert.equal(
      isMaintenanceMutation(request(path, "POST")),
      true,
      path + " POST must be maintenance protected"
    );
  }

  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    assert.equal(
      isMaintenanceMutation(request("/api/development/profile", method)),
      false,
      method + " must remain readable"
    );
  }

  for (const path of ["/", "/healthz", "/markets", "/options", "/research", "/trader"]) {
    assert.equal(
      isMaintenanceMutation(request(path, "POST")),
      false,
      path + " is outside the private maintenance mutation roots"
    );
  }
});

test("disabled maintenance is inert and strict non-false values fail closed", async () => {
  const target = request("/api/development/profile", "POST");

  for (const env of [
    {},
    { NIVEDGE_MAINTENANCE_MODE: "" },
    { NIVEDGE_MAINTENANCE_MODE: "   " },
    { NIVEDGE_MAINTENANCE_MODE: "false" },
    { NIVEDGE_MAINTENANCE_MODE: " false " }
  ]) {
    assert.equal(checkWorkerMaintenance(target, env), null);
  }

  for (const value of ["true", "TRUE", "False", "1", "on", "tru"]) {
    const response = checkWorkerMaintenance(target, {
      NIVEDGE_MAINTENANCE_MODE: value
    });
    assert.ok(response instanceof Response);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: "maintenance_mode"
    });
    assert.equal(response.headers.get("retry-after"), "60");
    assert.match(
      response.headers.get("cache-control") ?? "",
      /private/i
    );
    assert.match(
      response.headers.get("cache-control") ?? "",
      /no-store/i
    );
    assert.match(
      response.headers.get("vary") ?? "",
      /cookie/i
    );
    assert.equal(
      response.headers.get("x-content-type-options"),
      "nosniff"
    );
  }
});

test("malformed encoded unsafe paths fail closed when maintenance is enabled", async () => {
  const malformed = new Request(
    "https://nivedge.example/api/development/%E0%A4%A",
    { method: "POST" }
  );
  const response = checkWorkerMaintenance(malformed, {
    NIVEDGE_MAINTENANCE_MODE: "true"
  });
  assert.ok(response instanceof Response);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    error: "maintenance_mode"
  });
});

test("maintenance does not block safe reads or public navigation when enabled", () => {
  const env = { NIVEDGE_MAINTENANCE_MODE: "true" };

  for (const req of [
    request("/healthz"),
    request("/markets"),
    request("/research"),
    request("/paper-trades"),
    request("/api/development/profile", "GET"),
    request("/account", "HEAD")
  ]) {
    assert.equal(checkWorkerMaintenance(req, env), null);
  }
});
