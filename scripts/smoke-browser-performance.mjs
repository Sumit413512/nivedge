import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { isAbsolute, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const tools = process.env.NIVEDGE_REHEARSAL_BROWSER_TOOLS;
assert.ok(tools && isAbsolute(tools), "Set NIVEDGE_REHEARSAL_BROWSER_TOOLS to an isolated Playwright installation.");
const { chromium } = createRequire(join(tools, "package.json"))("playwright");

const port = 3103;
const origin = `http://127.0.0.1:${port}`;
const routes = [
  "/", "/markets", "/markets/overview", "/markets/equities",
  "/markets/crypto", "/markets/fx", "/options", "/strategies",
  "/research", "/trader", "/watchlist"
];
const budgets = {
  documentTransferBytes: 20_000,
  scriptTransferBytes: 185_000,
  stylesheetTransferBytes: 40_000,
  firstContentfulPaintMs: 1_000,
  largestContentfulPaintMs: 2_500,
  cumulativeLayoutShift: 0.1,
  commandReadyMs: 1_800,
  sessionProbeRequests: 0
};

async function waitForServer(server) {
  for (let attempt = 0; attempt < 60; attempt++) {
    assert.equal(server.exitCode, null, "The browser smoke server exited during startup.");
    const response = await fetch(`${origin}/healthz`, {
      signal: AbortSignal.timeout(500)
    }).catch(() => null);
    await response?.body?.cancel();
    if (response?.ok) return;
    await sleep(250);
  }
  assert.fail("The browser smoke server did not become ready.");
}

async function measureRoute(browser, path) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
    serviceWorkers: "block"
  });

  try {
    // Routing also disables Chromium's HTTP cache for this cold visit.
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort()
    );
    const page = await context.newPage();
    page.setDefaultTimeout(5_000);
    let sessionProbeRequests = 0;
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.origin === origin && url.pathname === "/api/account/session") {
        sessionProbeRequests += 1;
      }
    });
    await page.addInitScript(() => {
      window.__nivedgeLocalVitals = {
        largestContentfulPaintMs: null,
        cumulativeLayoutShift: 0,
        lcpSupported: false,
        clsSupported: false
      };

      try {
        const lcpObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) window.__nivedgeLocalVitals.largestContentfulPaintMs = last.startTime;
        });
        lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
        window.__nivedgeLocalVitals.lcpSupported = true;
      } catch {}

      try {
        const clsObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) {
              window.__nivedgeLocalVitals.cumulativeLayoutShift += entry.value;
            }
          }
        });
        clsObserver.observe({ type: "layout-shift", buffered: true });
        window.__nivedgeLocalVitals.clsSupported = true;
      } catch {}
    });
    const response = await page.goto(origin + path, { waitUntil: "load" });
    assert.equal(response?.status(), 200, `${path} must return HTTP 200.`);
    assert.equal(page.url(), origin + path, `${path} must render without a redirect.`);
    await page.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0);
    await page.waitForFunction(
      () => window.__nivedgeLocalVitals?.largestContentfulPaintMs !== null
    );
    await page.evaluate(async () => {
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      );
    });

    const metrics = await page.evaluate(() => {
      const navigation = performance.getEntriesByType("navigation")[0];
      const resources = performance.getEntriesByType("resource").filter((entry) =>
        entry.responseEnd <= navigation.loadEventEnd &&
        new URL(entry.name).origin === location.origin
      );
      const transferred = (extension) => resources
        .filter((entry) => new URL(entry.name).pathname.endsWith(extension))
        .reduce((bytes, entry) => bytes + entry.transferSize, 0);

      const localVitals = window.__nivedgeLocalVitals;
      if (!localVitals?.lcpSupported || !localVitals?.clsSupported) {
        throw new Error("Chromium did not expose the required LCP/CLS performance observers.");
      }

      return {
        documentTransferBytes: navigation.transferSize,
        scriptTransferBytes: transferred(".js"),
        stylesheetTransferBytes: transferred(".css"),
        firstContentfulPaintMs: performance.getEntriesByName("first-contentful-paint")[0].startTime,
        largestContentfulPaintMs: localVitals.largestContentfulPaintMs,
        cumulativeLayoutShift: localVitals.cumulativeLayoutShift
      };
    });
    for (const [name, value] of Object.entries(metrics)) {
      const lowerBound = name === "cumulativeLayoutShift" ? 0 : Number.EPSILON;
      assert.ok(
        Number.isFinite(value) && value >= lowerBound,
        `${path} did not produce valid ${name}.`
      );
    }

    const find = page.getByRole("button", { name: /^Find/ });
    const command = page.getByRole("dialog", { name: "Find a Nivedge destination" });
    const commandOpenStartedAt = await page.evaluate(() => performance.now());
    await find.tap();
    await command.waitFor();
    metrics.commandReadyMs = await page.evaluate(
      (startedAt) => Math.round(performance.now() - startedAt),
      commandOpenStartedAt
    );
    await page.keyboard.press("Escape");
    await command.waitFor({ state: "hidden" });
    await page.waitForTimeout(50);
    assert.equal(
      sessionProbeRequests,
      0,
      `${path} must not request /api/account/session when customer Auth is disabled.`
    );
    metrics.sessionProbeRequests = sessionProbeRequests;

    if (path === "/trader") {
      const actions = page.getByRole("region", { name: "Trader action bar" });
      const paper = actions.getByRole("button", { name: "Paper Trade", exact: true });
      const target = await paper.boundingBox();
      assert.ok(target && target.width >= 44 && target.height >= 44, "Paper Trade must offer a 44px touch target.");
      const rowWidth = await paper.evaluate((button) => button.parentElement.getBoundingClientRect().width);
      assert.ok(target.width >= rowWidth - 1, "Paper Trade must span the mobile action row.");
      assert.equal(await actions.getByRole("button").first().innerText(), "Paper Trade");
      await paper.tap();
      const planner = page.locator("#paper-trade");
      await page.waitForFunction(() => {
        const section = document.querySelector("#paper-trade");
        const top = section?.getBoundingClientRect().top;
        return document.activeElement === section && top >= 0 && top < innerHeight / 2;
      });
      await planner.getByRole("heading", { name: "Paper trade the idea." }).waitFor();
    }

    return metrics;
  } finally {
    await context.close();
  }
}

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
  {
    env: {
      ...process.env,
      NIVEDGE_EXTERNAL_MARKET_DATA_DISABLED: "true",
      NIVEDGE_CUSTOMER_AUTH_ENABLED: "false"
    },
    stdio: ["ignore", "inherit", "inherit"]
  }
);

try {
  await waitForServer(server);
  const browser = await chromium.launch({
    executablePath: process.env.NIVEDGE_BROWSER_EXECUTABLE
  });
  try {
    const observed = {};
    for (const path of routes) {
      const response = await fetch(origin + path, { signal: AbortSignal.timeout(5_000) });
      assert.equal(response.status, 200, `${path} failed warm-up.`);
      await response.arrayBuffer();
      observed[path] = await measureRoute(browser, path);
    }

    console.log(JSON.stringify({
      kind: "nivedge-local-production-browser-performance-v2",
      viewportWidth: 360,
      budgets,
      routes: observed
    }, null, 2));

    for (const [path, metrics] of Object.entries(observed)) {
      for (const [name, limit] of Object.entries(budgets)) {
        assert.ok(metrics[name] <= limit, `${path} exceeded ${name}: ${metrics[name]} > ${limit}.`);
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  server.kill("SIGTERM");
}
