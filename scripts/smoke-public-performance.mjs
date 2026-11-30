import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";

const port = 3102;
const baseUrl = `http://127.0.0.1:${port}`;
const nextBin = "node_modules/next/dist/bin/next";
const routes = [
  "/",
  "/markets",
  "/options",
  "/research",
  "/trader",
  "/paper-trades"
];

const hardRequestTimeoutMs = 4_000;
const warmedRouteBudgetMs = 1_500;
const burstBudgetMs = 5_000;
const maxHtmlBytes = 1_000_000;
const sampleCount = 5;

const server = spawn(
  process.execPath,
  [nextBin, "start", "-p", String(port)],
  {
    env: {
      ...process.env,
      NODE_ENV: "production"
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

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/healthz`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2_000)
      });
      if (response.ok) return;
      lastError = new Error(`healthz returned ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(400);
  }
  throw new Error(
    `Performance smoke server did not become ready. ${lastError ?? ""}\n${output}`
  );
}

async function timedHtml(path) {
  const started = performance.now();
  const response = await fetch(baseUrl + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(hardRequestTimeoutMs)
  });
  const bytes = new Uint8Array(await response.arrayBuffer()).byteLength;
  const elapsedMs = performance.now() - started;

  assert(response.status === 200, `${path} returned ${response.status}`);
  assert(
    (response.headers.get("content-type") ?? "").toLowerCase().includes("text/html"),
    `${path} must remain an HTML route`
  );
  assert(
    bytes <= maxHtmlBytes,
    `${path} HTML grew to ${bytes} bytes; budget is ${maxHtmlBytes}`
  );
  return { elapsedMs, bytes };
}

function percentile95(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
}

try {
  await waitForServer();

  // Warm every route before measuring. This budget is for regression detection,
  // not cold-start or production-network SLA claims.
  for (const path of routes) {
    await timedHtml(path);
  }

  const routeMetrics = {};
  for (const path of routes) {
    const samples = [];
    let largestBody = 0;
    for (let index = 0; index < sampleCount; index += 1) {
      const result = await timedHtml(path);
      samples.push(result.elapsedMs);
      largestBody = Math.max(largestBody, result.bytes);
    }

    const p95Ms = percentile95(samples);
    assert(
      p95Ms <= warmedRouteBudgetMs,
      `${path} warmed p95 ${p95Ms.toFixed(1)}ms exceeds development budget ${warmedRouteBudgetMs}ms`
    );
    routeMetrics[path] = {
      p95Ms: Number(p95Ms.toFixed(1)),
      maxHtmlBytes: largestBody
    };
  }

  const burstRequests = Array.from(
    { length: 18 },
    (_, index) => routes[index % routes.length]
  );
  const burstStarted = performance.now();
  const burstResults = await Promise.all(
    burstRequests.map((path) => timedHtml(path))
  );
  const burstElapsedMs = performance.now() - burstStarted;

  assert(
    burstElapsedMs <= burstBudgetMs,
    `18-request public burst took ${burstElapsedMs.toFixed(1)}ms; budget is ${burstBudgetMs}ms`
  );
  assert(
    burstResults.every((result) => result.elapsedMs <= hardRequestTimeoutMs),
    "At least one burst request exceeded the hard request timeout."
  );

  console.log(
    "Development public performance smoke passed:",
    JSON.stringify({
      scope: "local production build; warmed loopback regression budget only",
      warmedRouteBudgetMs,
      hardRequestTimeoutMs,
      maxHtmlBytes,
      burst: {
        requests: burstRequests.length,
        elapsedMs: Number(burstElapsedMs.toFixed(1)),
        budgetMs: burstBudgetMs
      },
      routes: routeMetrics
    })
  );
} finally {
  if (!server.killed) server.kill("SIGTERM");
}
