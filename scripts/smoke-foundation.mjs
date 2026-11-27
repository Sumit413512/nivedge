import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const port = 3100;
const baseUrl = `http://127.0.0.1:${port}`;
const nextBin = "node_modules/next/dist/bin/next";
const server = spawn(process.execPath, [nextBin, "start", "-p", String(port)], { env: { ...process.env, NODE_ENV: "production" }, stdio: ["ignore", "pipe", "pipe"] });
let output = "";
server.stdout.on("data", (chunk) => { output += chunk.toString(); });
server.stderr.on("data", (chunk) => { output += chunk.toString(); });
function assert(condition, message) { if (!condition) throw new Error(message); }
async function waitForServer() { const deadline = Date.now() + 30_000; let lastError; while (Date.now() < deadline) { try { const response = await fetch(`${baseUrl}/healthz`, { cache: "no-store" }); if (response.ok) return; lastError = new Error(`healthz returned ${response.status}`); } catch (error) { lastError = error; } await sleep(400); } throw new Error(`Production server did not become ready. ${lastError ?? ""}\n${output}`); }

try {
  await waitForServer();
  const home = await fetch(`${baseUrl}/`, { cache: "no-store" });
  assert(home.status === 200, `Homepage returned ${home.status}`);
  const html = await home.text();
  assert(html.includes("NIVEDGE"), "Homepage does not contain the NIVEDGE wordmark.");
  assert(
    html.includes("Built for Indian traders") && html.includes("Open Markets") && html.includes('id="paper-example-title"'),
    "Homepage does not render the India-first option-chain link and simulated paper preview."
  );
  assert(!html.includes("Evidence before execution"), "Homepage reintroduced a prohibited cross-project signature phrase.");

  for (const path of ["/markets", "/research", "/trader", "/options", "/brokers", "/verification", "/methodology", "/security", "/experts", "/opportunities"]) {
    const response = await fetch(`${baseUrl}${path}`, { cache: "no-store" });
    assert(response.status === 200, `${path} returned ${response.status}`);
  }
  for (const path of ["/experts/not-a-real-expert", "/opportunities/not-a-real-version", "/opportunities/not-a-real-version/stress"]) {
    const response = await fetch(`${baseUrl}${path}`, { cache: "no-store" });
    assert(response.status === 404, `${path} must fail closed with 404, received ${response.status}`);
  }

  const health = await fetch(`${baseUrl}/healthz`, { cache: "no-store" });
  assert(health.status === 200, `/healthz returned ${health.status}`);
  const payload = await health.json();
  assert(payload.status === "ok", "/healthz status is not ok.");
  assert(payload.service === "nivedge-web", "/healthz service identifier is unexpected.");
  assert(Object.keys(payload).sort().join(",") === "service,status", "/healthz exposes unexpected internal metadata.");
  assert(health.headers.get("cache-control")?.includes("no-store"), "/healthz must be non-cacheable.");
  const requiredHeaders = { "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "strict-origin-when-cross-origin", "cross-origin-opener-policy": "same-origin", "cross-origin-resource-policy": "same-origin", "permissions-policy": "camera=(), microphone=(), geolocation=()" };
  for (const [name, expected] of Object.entries(requiredHeaders)) assert(home.headers.get(name) === expected, `Missing or unexpected ${name} header.`);
  assert(home.headers.get("strict-transport-security")?.includes("max-age=31536000"), "Strict-Transport-Security header is missing or malformed.");
  assert(home.headers.get("x-powered-by") === null, "X-Powered-By must remain disabled.");
  console.log("Nivedge product-shell runtime smoke passed: public routes, fail-closed dynamic routes, minimal health response, cache policy, complete security-header baseline and framework-header suppression verified.");
} finally { if (!server.killed) server.kill("SIGTERM"); }
