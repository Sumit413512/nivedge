import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const smoke = readFileSync(
  "scripts/product-rehearsal/test-runtime-diagnostics-smoke.mjs",
  "utf8"
);
const workflow = readFileSync(
  ".github/workflows/product-rehearsal.yml",
  "utf8"
);

for (const required of [
  'page.on("console"',
  'message.type() !== "error"',
  'page.on("pageerror"',
  'page.on("requestfailed"',
  'page.on("response"',
  "response.status() < 500",
  'url.pathname',
  'return "<external>"',
  'waitUntil: "networkidle"',
  'await page.locator("main").waitFor()',
  '"/paper-trades"',
  '"/security"',
  "metadata-only"
]) {
  assert(
    smoke.includes(required),
    `Runtime diagnostics smoke is missing required behavior/boundary: ${required}`
  );
}

for (const forbidden of [
  "message.text(",
  "response.text(",
  "response.json(",
  "request.headers(",
  "request.allHeaders(",
  "request.postData(",
  "request.postDataBuffer(",
  "context.cookies(",
  "page.context().cookies(",
  ".searchParams",
  ".search",
  ".hash"
]) {
  assert(
    !smoke.includes(forbidden),
    `Runtime diagnostics must not capture sensitive/request payload details: ${forbidden}`
  );
}

const mainJourney =
  "node scripts/product-rehearsal/test-browser.mjs";
const accessibility =
  "node scripts/product-rehearsal/test-accessibility-smoke.mjs";
const diagnostics =
  "node scripts/product-rehearsal/test-runtime-diagnostics-smoke.mjs";

assert(
  workflow.includes(diagnostics),
  "Product rehearsal must execute the runtime diagnostics smoke against the running loopback app."
);
assert(
  workflow.indexOf(diagnostics) >
    workflow.indexOf(mainJourney) &&
    workflow.indexOf(diagnostics) >
      workflow.indexOf(accessibility),
  "Runtime diagnostics must run after the main product/browser and accessibility journeys so it cannot replace existing acceptance."
);

console.log(
  "Runtime diagnostics source contract passed: console/page/request/5xx monitoring, core-route coverage, metadata-only failure evidence and product-rehearsal ordering verified."
);
