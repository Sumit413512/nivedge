import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const port = 3101;
const baseUrl = `http://127.0.0.1:${port}`;
const nextBin = "node_modules/next/dist/bin/next";
const server = spawn(
  process.execPath,
  [nextBin, "start", "-p", String(port)],
  {
    env: {
      ...process.env,
      NODE_ENV: "production",
      NIVEDGE_MAINTENANCE_MODE: "true"
    },
    stdio: ["ignore", "pipe", "pipe"]
  }
);

let output = "";
server.stdout.on("data", (chunk) => {
  output += chunk.toString();
});
server.stderr.on("data", (chunk) => {
  output += chunk.toString();
});

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  let lastError;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/healthz`, {
        cache: "no-store"
      });
      if (response.ok) return;
      lastError = new Error(`healthz returned ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(400);
  }

  throw new Error(
    `Maintenance smoke server did not become ready. ${lastError ?? ""}\n${output}`
  );
}

async function readJson(response) {
  const contentType = response.headers.get("content-type") ?? "";
  assert.match(
    contentType,
    /^application\/json(?:;|$)/i,
    "Expected JSON response."
  );
  return response.json();
}

try {
  await waitForServer();

  const health = await fetch(`${baseUrl}/healthz`, {
    cache: "no-store"
  });
  assert.equal(health.status, 200);
  assert.deepEqual(await readJson(health), {
    status: "ok",
    service: "nivedge-web"
  });

  const home = await fetch(`${baseUrl}/`, {
    cache: "no-store"
  });
  assert.equal(
    home.status,
    200,
    "Public read-only homepage must remain available in maintenance mode."
  );
  await home.body?.cancel();

  const read = await fetch(
    `${baseUrl}/api/development/paper?requestId=00000000-0000-4000-8000-000000000000`,
    { cache: "no-store" }
  );
  assert.equal(
    read.status,
    404,
    "Safe development read must continue to its normal disabled-runtime boundary."
  );
  assert.deepEqual(await readJson(read), { error: "not_found" });

  for (const path of [
    "/api/development/paper",
    "/api/development/profile"
  ]) {
    const response = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: "{}",
      cache: "no-store"
    });

    assert.equal(
      response.status,
      503,
      `${path} mutation must be blocked before route/Auth/database handling.`
    );
    assert.deepEqual(
      await readJson(response),
      { error: "maintenance_mode" },
      `${path} must expose only the stable maintenance error contract.`
    );
    assert.equal(
      response.headers.get("retry-after"),
      "60",
      `${path} must include bounded retry guidance.`
    );
    const cacheControl = (
      response.headers.get("cache-control") ?? ""
    ).toLowerCase();
    assert.ok(
      cacheControl.includes("private") &&
        cacheControl.includes("no-store"),
      `${path} maintenance response must never be cached.`
    );
    assert.ok(
      (response.headers.get("vary") ?? "")
        .toLowerCase()
        .split(",")
        .map((item) => item.trim())
        .includes("cookie"),
      `${path} maintenance response must retain cookie variance.`
    );
    assert.equal(
      response.headers.get("x-content-type-options"),
      "nosniff"
    );
  }

  console.log(
    "Maintenance production smoke passed: public/liveness reads remain available while private mutations fail closed with 503 before disabled development Auth/API handling."
  );
} finally {
  if (!server.killed) server.kill("SIGTERM");
}
