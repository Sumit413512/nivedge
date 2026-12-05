import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-customer-preferences-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, [
    "src/modules/identity/customer-preferences.ts",
    "src/modules/identity/customer-preference-presentation.ts",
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
    "Customer preference module compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const preferences = require(
    join(temp, "modules/identity/customer-preferences.js")
  );
  const presentation = require(
    join(temp, "modules/identity/customer-preference-presentation.js")
  );

  const defaults = preferences.readCustomerPreferences({});
  assert.equal(defaults.version, 1);
  assert.equal(defaults.tradingStyle, "mixed");
  assert.deepEqual(defaults.preferredSegments, ["indian_indices", "options"]);
  assert.equal(defaults.timeZone, "Asia/Kolkata");
  assert.equal(defaults.defaultQuantity, 1);
  assert.equal(defaults.riskPerTradeBps, 100);
  assert.equal(defaults.defaultAlertDirection, "above");
  assert.equal(defaults.priceAlertNotificationIntent, false);
  assert.equal(defaults.productUpdateIntent, false);
  assert.equal(defaults.theme, "system");
  assert.equal(preferences.hasCustomerPreferencesMetadata({}), false);

  const utcPresentation = presentation.formatCustomerPreferenceTimestamp(
    "2026-12-05T10:00:00.000Z",
    "UTC"
  );
  const indiaPresentation = presentation.formatCustomerPreferenceTimestamp(
    "2026-12-05T10:00:00.000Z",
    "Asia/Kolkata"
  );
  assert.deepEqual(utcPresentation, {
    isoTimestamp: "2026-12-05T10:00:00.000Z",
    timeZone: "UTC",
    label: "05 Dec 2026 · 10:00 · UTC"
  });
  assert.deepEqual(indiaPresentation, {
    isoTimestamp: "2026-12-05T10:00:00.000Z",
    timeZone: "Asia/Kolkata",
    label: "05 Dec 2026 · 15:30 · Asia/Kolkata"
  });
  assert.throws(
    () =>
      presentation.formatCustomerPreferenceTimestamp(
        "not-a-timestamp",
        "UTC"
      ),
    /customer timestamp/
  );

  const parsed = preferences.parseCustomerPreferenceInput({
    tradingStyle: "swing",
    preferredSegments: ["equities", "crypto_spot", "options"],
    timeZone: "UTC",
    defaultQuantity: "25",
    riskPerTradePercent: "1.25",
    defaultAlertDirection: "below",
    priceAlertNotificationIntent: "on",
    productUpdateIntent: null,
    theme: "dark"
  });
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.value, {
    version: 1,
    tradingStyle: "swing",
    preferredSegments: ["equities", "crypto_spot", "options"],
    timeZone: "UTC",
    defaultQuantity: 25,
    riskPerTradeBps: 125,
    defaultAlertDirection: "below",
    priceAlertNotificationIntent: true,
    productUpdateIntent: false,
    theme: "dark"
  });
  assert.equal(preferences.riskPercentLabel(parsed.value), "1.25");

  const metadata = {
    unrelated_profile_value: "preserve-me",
    nivedge_preferences: parsed.value
  };
  assert.equal(preferences.hasCustomerPreferencesMetadata(metadata), true);
  assert.deepEqual(preferences.readCustomerPreferences(metadata), parsed.value);

  const corrupt = preferences.readCustomerPreferences({
    nivedge_preferences: {
      version: 1,
      tradingStyle: "unsafe",
      preferredSegments: ["equities", "bad"],
      timeZone: "Mars/Olympus",
      defaultQuantity: -4,
      riskPerTradeBps: 99999,
      defaultAlertDirection: "sideways",
      priceAlertNotificationIntent: "yes",
      productUpdateIntent: true,
      theme: "neon"
    }
  });
  assert.equal(corrupt.tradingStyle, "mixed");
  assert.deepEqual(corrupt.preferredSegments, ["equities"]);
  assert.equal(corrupt.timeZone, "Asia/Kolkata");
  assert.equal(corrupt.defaultQuantity, 1);
  assert.equal(corrupt.riskPerTradeBps, 100);
  assert.equal(corrupt.defaultAlertDirection, "above");
  assert.equal(corrupt.priceAlertNotificationIntent, false);
  assert.equal(corrupt.productUpdateIntent, true);
  assert.equal(corrupt.theme, "system");

  const invalidCases = [
    {
      input: {
        tradingStyle: "scalp",
        preferredSegments: ["options"],
        timeZone: "UTC",
        defaultQuantity: "1",
        riskPerTradePercent: "1",
        defaultAlertDirection: "above",
        priceAlertNotificationIntent: null,
        productUpdateIntent: null,
        theme: "system"
      },
      field: "tradingStyle"
    },
    {
      input: {
        tradingStyle: "swing",
        preferredSegments: ["options", "unsafe"],
        timeZone: "UTC",
        defaultQuantity: "1",
        riskPerTradePercent: "1",
        defaultAlertDirection: "above",
        priceAlertNotificationIntent: null,
        productUpdateIntent: null,
        theme: "system"
      },
      field: "preferredSegments"
    },
    {
      input: {
        tradingStyle: "swing",
        preferredSegments: [],
        timeZone: "UTC",
        defaultQuantity: "1",
        riskPerTradePercent: "1",
        defaultAlertDirection: "above",
        priceAlertNotificationIntent: null,
        productUpdateIntent: null,
        theme: "system"
      },
      field: "preferredSegments"
    },
    {
      input: {
        tradingStyle: "swing",
        preferredSegments: ["equities"],
        timeZone: "Europe/Paris",
        defaultQuantity: "1",
        riskPerTradePercent: "1",
        defaultAlertDirection: "above",
        priceAlertNotificationIntent: null,
        productUpdateIntent: null,
        theme: "system"
      },
      field: "timeZone"
    },
    {
      input: {
        tradingStyle: "swing",
        preferredSegments: ["equities"],
        timeZone: "UTC",
        defaultQuantity: "0",
        riskPerTradePercent: "1",
        defaultAlertDirection: "above",
        priceAlertNotificationIntent: null,
        productUpdateIntent: null,
        theme: "system"
      },
      field: "defaultQuantity"
    },
    {
      input: {
        tradingStyle: "swing",
        preferredSegments: ["equities"],
        timeZone: "UTC",
        defaultQuantity: "1",
        riskPerTradePercent: "5.01",
        defaultAlertDirection: "above",
        priceAlertNotificationIntent: null,
        productUpdateIntent: null,
        theme: "system"
      },
      field: "riskPerTradePercent"
    },
    {
      input: {
        tradingStyle: "swing",
        preferredSegments: ["equities"],
        timeZone: "UTC",
        defaultQuantity: "1",
        riskPerTradePercent: "1",
        defaultAlertDirection: "sideways",
        priceAlertNotificationIntent: null,
        productUpdateIntent: null,
        theme: "system"
      },
      field: "defaultAlertDirection"
    },
    {
      input: {
        tradingStyle: "swing",
        preferredSegments: ["equities"],
        timeZone: "UTC",
        defaultQuantity: "1",
        riskPerTradePercent: "1",
        defaultAlertDirection: "above",
        priceAlertNotificationIntent: null,
        productUpdateIntent: null,
        theme: "neon"
      },
      field: "theme"
    }
  ];

  for (const invalid of invalidCases) {
    const result = preferences.parseCustomerPreferenceInput(invalid.input);
    assert.deepEqual(
      result,
      { ok: false, field: invalid.field },
      "Invalid preference field must fail closed: " + invalid.field
    );
  }

  const page = readFileSync(
    "src/app/(customer-auth)/account/preferences/page.tsx",
    "utf8"
  );
  const actions = readFileSync(
    "src/app/(customer-auth)/account/preferences/actions.ts",
    "utf8"
  );
  const styles = readFileSync(
    "src/app/(customer-auth)/account/preferences/preferences.module.css",
    "utf8"
  );
  const account = readFileSync(
    "src/app/(customer-auth)/account/page.tsx",
    "utf8"
  );
  const presentationSource = readFileSync(
    "src/modules/identity/customer-preference-presentation.ts",
    "utf8"
  );
  const accountStyles = readFileSync(
    "src/app/(customer-auth)/account.module.css",
    "utf8"
  );
  const securityPage = readFileSync(
    "src/app/(customer-auth)/account/security/page.tsx",
    "utf8"
  );
  const securityManager = readFileSync(
    "src/app/(customer-auth)/account/security/customer-security-manager.tsx",
    "utf8"
  );
  const securityPageStyles = readFileSync(
    "src/app/(customer-auth)/account/security/security-page.module.css",
    "utf8"
  );
  const securityManagerStyles = readFileSync(
    "src/app/(customer-auth)/account/security/customer-security-manager.module.css",
    "utf8"
  );
  const rootLayout = readFileSync(
    "src/app/layout.tsx",
    "utf8"
  );
  const browser = readFileSync(
    "scripts/customer-auth-rehearsal/test-browser.mjs",
    "utf8"
  );
  const pkg = readFileSync("package.json", "utf8");
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");

  for (const contract of [
    "getCustomerAuthConfig()",
    "createSupabaseServerClient({ httpOnly: true })",
    "client.auth.getUser()",
    "isVerifiedCustomer(data.user)",
    'redirect("/sign-in")',
    "readCustomerPreferences(data.user.user_metadata)",
    "hasCustomerPreferencesMetadata"
  ]) {
    assert.ok(page.includes(contract), `Preference page is missing auth/read contract: ${contract}`);
  }

  for (const boundary of [
    "USER-CONTROLLED METADATA · NOT AUTHORIZATION",
    "never trusted for account permissions",
    "does not activate email, push, SMS, or background market",
    "Applied to protected Account, Preferences and Security surfaces",
    "do not create or submit an order"
  ]) {
    assert.ok(page.includes(boundary), `Preference boundary is missing: ${boundary}`);
  }

  for (const actionContract of [
    "requireCustomerAuthAction()",
    "client.auth.getUser()",
    "isVerifiedCustomer(data.user)",
    "parseCustomerPreferenceInput",
    "metadataRoot(user.user_metadata)",
    "metadata[customerPreferencesMetadataKey] = parsed.value",
    "client.auth.updateUser({ data: metadata })",
    "metadata[customerPreferencesMetadataKey] = null"
  ]) {
    assert.ok(actions.includes(actionContract), `Preference action contract is missing: ${actionContract}`);
  }

  for (const forbidden of [
    "auth.admin",
    "service_role",
    "app_metadata",
    "submitOrder(",
    "placeOrder(",
    "broker_execute",
    "access_token",
    "client_secret"
  ]) {
    assert.ok(
      !actions.includes(forbidden),
      `Preference action must not activate authorization/execution behavior: ${forbidden}`
    );
  }

  assert.ok(
    account.includes('href="/account/preferences"') &&
      account.includes("preferencesSaved") &&
      account.includes("Account-scoped planning defaults"),
    "Account overview must expose preference state and management."
  );

  assert.ok(
    account.includes("readCustomerPreferences(data.user.user_metadata)") &&
      account.includes("formatCustomerPreferenceTimestamp(") &&
      account.includes("data-time-zone={preferences.timeZone}") &&
      account.includes("dateTime={accountCreated.isoTimestamp}"),
    "Protected Account must consume the saved timezone for account timestamp presentation."
  );

  for (const forbidden of [
    "Date.now(",
    "new Date()",
    "fetch(",
    "createSupabase",
    "submitOrder(",
    "placeOrder("
  ]) {
    assert.ok(
      !presentationSource.includes(forbidden),
      `Timezone presentation helper must stay pure and display-only: ${forbidden}`
    );
  }

  assert.ok(
    account.includes("data-theme={preferences.theme}") &&
      page.includes("data-theme={preferences.theme}") &&
      securityPage.includes("data-theme={preferences.theme}") &&
      securityPage.includes("theme={preferences.theme}") &&
      securityManager.includes("data-theme={theme}"),
    "Saved theme must be scoped across protected Account, Preferences and Security surfaces."
  );

  for (const [name, css] of [
    ["account", accountStyles],
    ["preferences", styles],
    ["security-page", securityPageStyles],
    ["security-manager", securityManagerStyles]
  ]) {
    assert.ok(
      css.includes('data-theme="dark"') || css.includes("data-theme=dark"),
      `${name} styles must include an explicit saved dark-theme scope.`
    );
    assert.ok(
      css.includes('data-theme="system"') || css.includes("data-theme=system"),
      `${name} styles must include a system-theme OS preference scope.`
    );
  }

  assert.ok(
    accountStyles.includes(
      "border-bottom: 1px solid var(--account-theme-border-soft) !important"
    ) &&
      !accountStyles.includes(
        "border-bottom: 1px solid #e3d5d8 !important"
      ),
    "Mobile Account dividers must follow the saved theme instead of leaking the light border."
  );

  for (const required of [
    "--security-danger-surface: #2d171a",
    "--security-warning-surface: #33231d",
    "--security-error-surface: #351c18",
    "--security-notice-surface: #32241e",
    "border-bottom: 1px solid var(--security-border-soft)"
  ]) {
    assert.ok(
      securityManagerStyles.includes(required),
      `Protected Security dark theme is missing nested palette coverage: ${required}`
    );
  }

  assert.ok(
    !rootLayout.includes("readCustomerPreferences") &&
      !rootLayout.includes("createSupabaseServerClient") &&
      !rootLayout.includes("data-theme"),
    "Public root layout must remain independent of customer preference/Auth session reads."
  );

  assert.ok(
    browser.includes("checkAccountPreferences") &&
      browser.includes('waitForURL(base + "/account/preferences?saved=1")') &&
      browser.includes('waitForURL(base + "/account/preferences?reset=1")') &&
      browser.includes("Mobile account preferences must fit") &&
      browser.includes('main[data-theme="dark"]') &&
      browser.includes("Protected Account must apply the saved dark theme"),
    "Customer auth rehearsal must exercise preference save/reload/reset/protection and mobile fit."
  );

  assert.ok(
    styles.includes("@media(max-width:820px)") &&
      styles.includes("@media(max-width:560px)") &&
      styles.includes("@media(prefers-color-scheme:dark)") &&
      styles.includes("data-theme=dark") &&
      styles.includes("data-theme=system") &&
      styles.includes(":focus-visible") &&
      styles.includes("prefers-reduced-motion"),
    "Preference workspace must preserve responsive, dark-mode, keyboard-focus and reduced-motion behavior."
  );

  assert.ok(
    pkg.includes('"test:customer-preferences": "node scripts/test-customer-preferences.mjs"') &&
      pkg.includes("npm run test:customer-preferences"),
    "Customer preference regression must be part of npm verify."
  );
  assert.ok(
    ci.includes("npm run test:customer-preferences"),
    "CI must execute the customer preference regression explicitly."
  );

  console.log(
    "Customer preference tests passed: strict metadata parsing, safe defaults, protected timezone/theme presentation, public-root isolation, no authorization/execution use and save/reload/reset browser coverage verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
