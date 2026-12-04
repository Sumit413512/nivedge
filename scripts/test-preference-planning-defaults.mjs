import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-preference-defaults-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, [
    "src/modules/planning/preference-query-defaults.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--skipLibCheck",
    "--strict",
    "--lib", "ES2022,DOM",
    "--ignoreConfig"
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });

  assert.equal(
    compiled.status,
    0,
    "Preference query-default module compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const defaults = require(
    join(temp, "modules/planning/preference-query-defaults.js")
  );

  assert.equal(defaults.readPlanningDefaultQuantity("1"), 1);
  assert.equal(defaults.readPlanningDefaultQuantity("25"), 25);
  assert.equal(defaults.readPlanningDefaultQuantity("1000000"), 1_000_000);
  for (const invalid of [
    undefined,
    null,
    25,
    "0",
    "-1",
    "1.5",
    "1000001",
    "1e3",
    " 25 ",
    ["25"],
    "<script>"
  ]) {
    assert.equal(
      defaults.readPlanningDefaultQuantity(invalid),
      undefined,
      "Invalid planning quantity must fail closed: " + JSON.stringify(invalid)
    );
  }

  assert.equal(defaults.readPlanningAlertDirection("above"), "above");
  assert.equal(defaults.readPlanningAlertDirection("below"), "below");
  for (const invalid of [undefined, null, "sideways", " BELOW ", ["below"]]) {
    assert.equal(
      defaults.readPlanningAlertDirection(invalid),
      undefined,
      "Invalid alert direction must fail closed: " + JSON.stringify(invalid)
    );
  }

  const preferencesPage = readFileSync(
    "src/app/(customer-auth)/account/preferences/page.tsx",
    "utf8"
  );
  const normalizedPreferencesPage = preferencesPage.replace(/\s+/g, " ");
  const preferenceStyles = readFileSync(
    "src/app/(customer-auth)/account/preferences/preferences.module.css",
    "utf8"
  );
  const traderPage = readFileSync("src/app/trader/page.tsx", "utf8");
  const trader = readFileSync("src/app/trader/trader-workspace.tsx", "utf8");
  const manual = readFileSync("src/app/trader/manual-paper-plan.tsx", "utf8");
  const brokerManual = readFileSync(
    "src/app/trader/broker-manual-paper-plan.tsx",
    "utf8"
  );
  const watchlistPage = readFileSync("src/app/watchlist/page.tsx", "utf8");
  const watchlist = readFileSync(
    "src/app/watchlist/watchlist-workspace.tsx",
    "utf8"
  );
  const browser = readFileSync(
    "scripts/customer-auth-rehearsal/test-browser.mjs",
    "utf8"
  );
  const pkg = readFileSync("package.json", "utf8");
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");

  for (const required of [
    "Use these defaults",
    "Prefill a planning workflow.",
    "/trader?symbol=NIFTY&quantity=",
    "/watchlist?direction=",
    "Risk preference ("
  ]) {
    assert.ok(
      preferencesPage.includes(required),
      `Preference launch surface is missing: ${required}`
    );
  }

  assert.ok(
    normalizedPreferencesPage.includes(
      "They do not create an alert, paper draft, position, or broker order."
    ),
    "Preference launches must be explicitly non-creating and non-executing."
  );

  assert.ok(
    normalizedPreferencesPage.includes(
      "capital sizing needs account value and stop-distance context"
    ),
    "Risk preference must not be auto-applied without a reviewed capital-sizing workflow."
  );

  assert.ok(
    traderPage.includes("readPlanningDefaultQuantity(params.quantity)") &&
      traderPage.includes("planningDefaultQuantity={planningDefaultQuantity}") &&
      traderPage.includes("planningDefaultQuantity])"),
    "Trader route must validate quantity before passing it into the client workspace."
  );

  assert.ok(
    trader.includes("readonly planningDefaultQuantity?: number") &&
      trader.includes("planningDefaultQuantity ? String(planningDefaultQuantity)") &&
      trader.includes("planningDefaultQuantity={planningDefaultQuantity}"),
    "Trader workspace must treat planning quantity as an explicit editable default."
  );

  assert.ok(
    manual.includes(
      'defaultValue={initial?.quantity ?? matchingReference?.lotSize ?? planningDefaultQuantity ?? ""}'
    ),
    "Option planner precedence must remain saved draft -> verified lot size -> planning default."
  );

  assert.ok(
    brokerManual.includes(
      'defaultValue={initial?.quantity ?? planningDefaultQuantity ?? ""}'
    ),
    "Cash planner must let an existing saved draft override the planning default."
  );

  assert.ok(
    watchlistPage.includes("readPlanningAlertDirection(params.direction)") &&
      watchlistPage.includes("initialAlertDirection={initialAlertDirection}") &&
      watchlist.includes('initialAlertDirection = "above"') &&
      watchlist.includes("useState<PriceAlertDirection>(initialAlertDirection)"),
    "Watchlist must validate and apply only the explicit alert-direction hint."
  );

  for (const forbidden of [
    "submitOrder(",
    "placeOrder(",
    "auth.admin",
    "service_role",
    "client_secret"
  ]) {
    assert.ok(
      !preferencesPage.includes(forbidden),
      `Preference launch surface must not activate execution/authorization behavior: ${forbidden}`
    );
  }

  assert.ok(
    browser.includes('waitForURL(base + "/trader?symbol=NIFTY&quantity=25#paper-trade")') &&
      browser.includes("Saved quantity preference must only prefill the explicit paper-planning launch.") &&
      browser.includes('waitForURL(base + "/watchlist?direction=below")') &&
      browser.includes("Saved alert direction must prefill the explicit Watchlist launch."),
    "Customer-auth browser rehearsal must prove explicit downstream default application."
  );

  assert.ok(
    preferenceStyles.includes(".useDefaults") &&
      preferenceStyles.includes(".launchGrid") &&
      preferenceStyles.includes("@media(max-width:820px)") &&
      preferenceStyles.includes("@media(max-width:560px)"),
    "Preference launch actions must remain responsive."
  );

  assert.ok(
    pkg.includes('"test:preference-planning-defaults": "node scripts/test-preference-planning-defaults.mjs"') &&
      pkg.includes("npm run test:preference-planning-defaults"),
    "Preference planning-default regression must be part of npm verify."
  );
  assert.ok(
    ci.includes("npm run test:preference-planning-defaults"),
    "CI must execute the preference planning-default regression explicitly."
  );

  console.log(
    "Preference downstream-default tests passed: bounded query parsing, explicit launch semantics, draft/lot-size precedence, Watchlist direction defaults and no execution authority verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
