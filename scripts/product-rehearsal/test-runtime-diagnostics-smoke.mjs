import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { isAbsolute } from "node:path";

const base = "http://127.0.0.1:3100";
const tools = process.env.NIVEDGE_REHEARSAL_BROWSER_TOOLS;

assert.ok(
  tools && isAbsolute(tools),
  "NIVEDGE_REHEARSAL_BROWSER_TOOLS must point to isolated browser tooling."
);

const { chromium } = createRequire(
  tools + "/package.json"
)("playwright");

const coreRoutes = [
  "/",
  "/markets",
  "/options",
  "/research",
  "/trader",
  "/paper-trades",
  "/security"
];

function safePath(value) {
  try {
    const url = new URL(value);
    return url.origin === base ? url.pathname : "<external>";
  } catch {
    return "<invalid>";
  }
}

function sameOrigin(value) {
  try {
    return new URL(value).origin === base;
  } catch {
    return false;
  }
}

function diagnosticFailure(route, diagnostics) {
  return JSON.stringify({
    route,
    consoleErrors: diagnostics.consoleErrors,
    pageErrors: diagnostics.pageErrors,
    failedRequests: diagnostics.failedRequests,
    serverErrors: diagnostics.serverErrors
  });
}

async function inspectRoute(browser, route) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 }
  });
  page.setDefaultTimeout(30000);

  const diagnostics = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    serverErrors: []
  };

  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const location = message.location();
    diagnostics.consoleErrors.push({
      sourcePath: safePath(location.url || base),
      line: Number.isSafeInteger(location.lineNumber)
        ? location.lineNumber
        : null,
      column: Number.isSafeInteger(location.columnNumber)
        ? location.columnNumber
        : null
    });
  });

  page.on("pageerror", (error) => {
    diagnostics.pageErrors.push({
      name:
        typeof error?.name === "string" && error.name.length <= 80
          ? error.name
          : "Error"
    });
  });

  page.on("requestfailed", (request) => {
    if (!sameOrigin(request.url())) return;
    diagnostics.failedRequests.push({
      method: request.method(),
      path: safePath(request.url()),
      resourceType: request.resourceType()
    });
  });

  page.on("response", (response) => {
    if (!sameOrigin(response.url()) || response.status() < 500) {
      return;
    }
    diagnostics.serverErrors.push({
      status: response.status(),
      path: safePath(response.url())
    });
  });

  try {
    const response = await page.goto(base + route, {
      waitUntil: "networkidle"
    });
    assert.ok(response, `${route} did not return a navigation response.`);
    assert.equal(
      response.status(),
      200,
      `${route} must return HTTP 200 during diagnostics rehearsal.`
    );
    await page.locator("main").waitFor();
    await page.waitForTimeout(250);

    assert.deepEqual(
      diagnostics,
      {
        consoleErrors: [],
        pageErrors: [],
        failedRequests: [],
        serverErrors: []
      },
      `Runtime diagnostics failed: ${diagnosticFailure(route, diagnostics)}`
    );
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch();
try {
  for (const route of coreRoutes) {
    await inspectRoute(browser, route);
  }

  console.log(
    "Development runtime diagnostics smoke passed: core routes produced no browser console errors, page exceptions, same-origin request failures or same-origin 5xx responses. Diagnostic output is metadata-only and excludes bodies, query strings, cookies and authorization headers."
  );
} finally {
  await browser.close();
}
