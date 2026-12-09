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

const interactiveRoles = new Set([
  "button",
  "link",
  "textbox",
  "searchbox",
  "combobox",
  "checkbox",
  "radio",
  "switch",
  "slider",
  "spinbutton",
  "menuitem",
  "tab"
]);

function axRole(node) {
  return node?.role?.value ?? "";
}

function axName(node) {
  return String(node?.name?.value ?? "").trim();
}

async function readAxTree(page) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Accessibility.enable");
    const { nodes } = await session.send(
      "Accessibility.getFullAXTree"
    );
    return nodes.filter((node) => !node.ignored);
  } finally {
    await session.detach();
  }
}

function requireAxNode(nodes, role, name) {
  const found = nodes.some(
    (node) =>
      axRole(node) === role &&
      (name === undefined || axName(node) === name)
  );
  assert.ok(
    found,
    `Accessibility tree is missing ${role}${
      name ? ` named "${name}"` : ""
    }.`
  );
}

function assertInteractiveNames(nodes, route) {
  const unnamed = nodes
    .filter((node) => interactiveRoles.has(axRole(node)))
    .filter((node) => axName(node).length === 0)
    .map((node) => ({
      role: axRole(node),
      nodeId: node.nodeId
    }));

  assert.deepEqual(
    unnamed,
    [],
    `${route} exposes interactive accessibility-tree nodes without accessible names.`
  );
}

async function assertHomeAccessibility(page) {
  await page.goto(base + "/", { waitUntil: "networkidle" });

  const skip = page.getByRole("link", {
    name: "Skip to main content"
  });
  await skip.waitFor();
  await page.keyboard.press("Tab");
  assert.ok(
    await skip.evaluate(
      (element) => document.activeElement === element
    ),
    "First keyboard focus must reach the skip link."
  );
  assert.equal(
    await skip.getAttribute("href"),
    "#main-content",
    "Skip link must target the canonical main-content anchor."
  );
  assert.equal(
    await page.locator("#main-content").count(),
    1,
    "Skip-link target must resolve to exactly one main content element."
  );

  const nodes = await readAxTree(page);
  requireAxNode(nodes, "main");
  requireAxNode(nodes, "navigation", "Primary navigation");
  requireAxNode(nodes, "navigation", "Account");
  requireAxNode(
    nodes,
    "heading",
    "Discover the market. Plan the trade."
  );
  requireAxNode(nodes, "button", "Find /");
  requireAxNode(nodes, "link", "Open Markets");
  requireAxNode(nodes, "link", "NIVEDGE home");
  assertInteractiveNames(nodes, "/");
}

async function assertReducedMotion(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "/", { waitUntil: "networkidle" });

  const result = await page.evaluate(() => {
    const parseDurations = (value) =>
      value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) =>
          part.endsWith("ms")
            ? Number.parseFloat(part) / 1000
            : Number.parseFloat(part)
        )
        .filter(Number.isFinite);

    const samples = Array.from(
      document.querySelectorAll("a, button")
    ).slice(0, 20);

    const transitionSeconds = samples.flatMap((element) =>
      parseDurations(
        getComputedStyle(element).transitionDuration
      )
    );
    const animationSeconds = samples.flatMap((element) =>
      parseDurations(
        getComputedStyle(element).animationDuration
      )
    );

    return {
      mediaMatches: window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches,
      scrollBehavior:
        getComputedStyle(document.documentElement)
          .scrollBehavior,
      maxTransitionSeconds: Math.max(
        0,
        ...transitionSeconds
      ),
      maxAnimationSeconds: Math.max(
        0,
        ...animationSeconds
      )
    };
  });

  assert.equal(
    result.mediaMatches,
    true,
    "Reduced-motion media preference must be active in the rehearsal."
  );
  assert.equal(
    result.scrollBehavior,
    "auto",
    "Reduced-motion mode must disable smooth document scrolling."
  );
  assert.ok(
    result.maxTransitionSeconds <= 0.001,
    `Reduced-motion transition duration is too long: ${result.maxTransitionSeconds}s.`
  );
  assert.ok(
    result.maxAnimationSeconds <= 0.001,
    `Reduced-motion animation duration is too long: ${result.maxAnimationSeconds}s.`
  );
}

async function assertReflowEquivalent(browser) {
  // A 1280 CSS-pixel desktop baseline viewed at 200% browser zoom
  // has roughly 640 CSS pixels available to the layout. This checks
  // the reflow consequence; it is not a claim of browser/AT certification.
  const page = await browser.newPage({
    viewport: { width: 640, height: 720 }
  });
  page.setDefaultTimeout(30000);

  try {
    for (const route of [
      "/",
      "/markets",
      "/options",
      "/research",
      "/trader",
      "/paper-trades"
    ]) {
      await page.goto(base + route, {
        waitUntil: "networkidle"
      });
      await page.locator("main").waitFor();

      const layout = await page.evaluate(() => ({
        htmlScrollWidth:
          document.documentElement.scrollWidth,
        htmlClientWidth:
          document.documentElement.clientWidth,
        mainCount:
          document.querySelectorAll("main").length
      }));

      assert.equal(
        layout.mainCount,
        1,
        `${route} must expose exactly one main landmark at the 200% reflow-equivalent viewport.`
      );
      assert.ok(
        layout.htmlScrollWidth <=
          layout.htmlClientWidth + 2,
        `${route} must not introduce page-level horizontal overflow at the 200% reflow-equivalent viewport.`
      );

      const headings = page.getByRole("heading", {
        level: 1
      });
      assert.ok(
        (await headings.count()) >= 1,
        `${route} must retain an H1 at the 200% reflow-equivalent viewport.`
      );

      const nodes = await readAxTree(page);
      requireAxNode(nodes, "main");
      requireAxNode(
        nodes,
        "navigation",
        "Primary navigation"
      );
      assertInteractiveNames(nodes, route);
    }
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 }
  });
  page.setDefaultTimeout(30000);

  await assertHomeAccessibility(page);
  await assertReducedMotion(page);
  await page.close();

  await assertReflowEquivalent(browser);

  console.log(
    "Development accessibility smoke passed: Chromium accessibility-tree landmarks/names, skip-link focus, unnamed-interactive rejection, reduced-motion behavior and 640 CSS-pixel 200%-zoom reflow-equivalent core-route checks verified. This is not WCAG or assistive-technology certification."
  );
} finally {
  await browser.close();
}
