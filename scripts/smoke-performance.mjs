import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";

const port = 3102;
const baseUrl = `http://127.0.0.1:${port}`;
const nextBin = "node_modules/next/dist/bin/next";

const routes = [
  "/healthz",
  "/",
  "/markets",
  "/markets/overview",
  "/markets/equities",
  "/markets/crypto",
  "/markets/fx",
  "/watchlist",
  "/options",
  "/research",
  "/trader",
  "/brokers"
];

const rounds = 4;
const concurrency = 4;
const requestTimeoutMs = 4_000;
const overallP95BudgetMs = 750;
const perRouteP95BudgetMs = 1_000;
const perRequestBudgetMs = 2_500;
const maxResponseBytes = 750_000;

const server = spawn(
  process.execPath,
  [nextBin, "start", "--hostname", "127.0.0.1", "--port", String(port)],
  {
    env: {
      ...process.env,
      NODE_ENV: "production",
      NIVEDGE_EXTERNAL_MARKET_DATA_DISABLED: "true"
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
        cache: "no-store",
        signal: AbortSignal.timeout(2_000)
      });
      if (response.ok) {
        await response.body?.cancel();
        return;
      }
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

async function timedRead(path) {
  const startedAt = performance.now();
  const response = await fetch(`${baseUrl}${path}`, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(requestTimeoutMs)
  });
  const body = await response.arrayBuffer();
  const elapsedMs = performance.now() - startedAt;

  assert.equal(
    response.status,
    200,
    `${path} returned ${response.status} during performance smoke.`
  );
  assert.ok(
    body.byteLength > 0,
    `${path} returned an empty response body.`
  );
  assert.ok(
    body.byteLength <= maxResponseBytes,
    `${path} exceeded the ${maxResponseBytes} byte SSR response budget: ${body.byteLength} bytes.`
  );
  assert.ok(
    elapsedMs <= perRequestBudgetMs,
    `${path} exceeded the ${perRequestBudgetMs} ms per-request local-production budget: ${elapsedMs.toFixed(1)} ms.`
  );

  return {
    path,
    elapsedMs,
    responseBytes: body.byteLength
  };
}

function percentile(values, fraction) {
  assert.ok(values.length > 0, "Percentile requires at least one sample.");
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(
    0,
    Math.min(
      sorted.length - 1,
      Math.ceil(sorted.length * fraction) - 1
    )
  );
  return sorted[index];
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function consume() {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index]);
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(limit, items.length) },
      () => consume()
    )
  );
  return results;
}

try {
  await waitForServer();

  // Warm each route once so the measured set reflects steady local production
  // rendering rather than first-touch cache/module initialization.
  for (const path of routes) {
    await timedRead(path);
  }

  const workload = Array.from(
    { length: rounds },
    () => routes
  ).flat();

  const samples = await runWithConcurrency(
    workload,
    concurrency,
    timedRead
  );

  const durations = samples.map((sample) => sample.elapsedMs);
  const p50 = percentile(durations, 0.5);
  const p95 = percentile(durations, 0.95);
  const max = Math.max(...durations);

  assert.ok(
    p95 <= overallP95BudgetMs,
    `Local-production p95 exceeded ${overallP95BudgetMs} ms: ${p95.toFixed(1)} ms.`
  );

  const routeMetrics = Object.fromEntries(
    routes.map((path) => {
      const routeSamples = samples.filter((sample) => sample.path === path);
      const routeDurations = routeSamples.map((sample) => sample.elapsedMs);
      const routeP95 = percentile(routeDurations, 0.95);
      assert.ok(
        routeP95 <= perRouteP95BudgetMs,
        `${path} p95 exceeded ${perRouteP95BudgetMs} ms: ${routeP95.toFixed(1)} ms.`
      );

      return [
        path,
        {
          samples: routeDurations.length,
          p50Ms: Number(percentile(routeDurations, 0.5).toFixed(1)),
          p95Ms: Number(routeP95.toFixed(1)),
          maxMs: Number(Math.max(...routeDurations).toFixed(1)),
          maxResponseBytes: Math.max(
            ...routeSamples.map((sample) => sample.responseBytes)
          )
        }
      ];
    })
  );

  console.log(
    JSON.stringify(
      {
        kind: "nivedge-local-production-performance-smoke-v2",
        runtime: "next-production-local",
        externalMarketData: "disabled-for-deterministic-rendering-budget",
        measuredRequests: samples.length,
        concurrency,
        budgets: {
          overallP95Ms: overallP95BudgetMs,
          perRouteP95Ms: perRouteP95BudgetMs,
          perRequestMaxMs: perRequestBudgetMs,
          maxResponseBytes
        },
        observed: {
          p50Ms: Number(p50.toFixed(1)),
          p95Ms: Number(p95.toFixed(1)),
          maxMs: Number(max.toFixed(1))
        },
        routes: routeMetrics,
        scope:
          "CI regression evidence for local NIVEDGE rendering and SSR response size only; public-provider latency, browser Core Web Vitals, geographic latency, licensed feeds, broker latency, capacity and SLA acceptance require separate evidence."
      },
      null,
      2
    )
  );
} finally {
  if (!server.killed) server.kill("SIGTERM");
}
