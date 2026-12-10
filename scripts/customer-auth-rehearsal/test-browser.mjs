import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";
import { isAbsolute } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { getCode, newEmail } from "./mailbox.mjs";

const base =
  process.env.NIVEDGE_AUTH_REHEARSAL_APP_URL ?? "http://127.0.0.1:55535";
assert.match(
  base,
  /^http:\/\/127\.0\.0\.1:\d{1,5}$/,
  "Auth rehearsal app URL must stay loopback-only."
);
const toolsDirectory = process.env.NIVEDGE_REHEARSAL_BROWSER_TOOLS;
assert.ok(toolsDirectory && isAbsolute(toolsDirectory), "Provide the isolated browser tools directory");
const adminEmail = process.env.NIVEDGE_REHEARSAL_ADMIN_EMAIL;
assert.match(
  adminEmail ?? "",
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  "Provide the isolated owner-admin rehearsal email"
);
const { chromium } = createRequire(toolsDirectory + "/package.json")("playwright");

for (let tries = 0; tries < 60; tries++) {
  const response = await fetch(base + "/healthz", { signal: AbortSignal.timeout(2000) }).catch(() => null);
  if (response?.ok) break;
  assert.ok(tries < 59, "The rehearsal app did not start");
  await delay(500);
}

async function requestCode(page, email) {
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send email code" }).click({ timeout: 35_000 });
  await page.getByLabel("Email code").waitFor();
  assert.equal(await page.getByLabel("Email code").evaluate(input => document.activeElement === input), true, "Focus must move to the code field");
  return getCode(email);
}

async function verifyCode(page, code) {
  await page.getByLabel("Email code").fill(code);
  await page.getByRole("button", { name: "Verify and continue" }).click();
}

async function checkAccount(page, email, expectedPath = "/dashboard") {
  await page.waitForFunction(
    (path) => window.location.pathname === path,
    expectedPath,
    { timeout: 30_000 }
  );
  assert.equal(new URL(page.url()).pathname, expectedPath, "Verified Auth must land on the expected protected route.");
  await page.getByRole("heading", { name: "Your trading dashboard" }).waitFor();
  await page.getByText(email, { exact: true }).waitFor();
  await page.getByRole("heading", { name: "Know what is active before you act." }).waitFor();
  await page.getByText("Public + gated", { exact: true }).waitFor();
  await page.getByText("Provider-gated", { exact: true }).waitFor();
  await page.getByText("Paper-first", { exact: true }).waitFor();
  await page.locator('a[href="/markets"]').filter({ hasText: "Markets" }).first().waitFor();
  await page.getByRole("link", { name: /Paper Trades & journal/ }).waitFor();
  assert.ok(await page.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Account command centre must fit its viewport");
  const sessionCookies = (await page.context().cookies()).filter((cookie) => cookie.name.startsWith("sb-"));
  assert.ok(sessionCookies.length > 0, "Expected an actual session cookie");
  assert.ok(sessionCookies.every((cookie) => cookie.httpOnly && cookie.sameSite === "Lax"));
}

function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = secret.toUpperCase().replace(/=+$/g, "").split("").map((character) => {
    const value = alphabet.indexOf(character);
    assert.ok(value >= 0, "Authenticator secret must use base32");
    return value.toString(2).padStart(5, "0");
  }).join("");
  const bytes = Buffer.alloc(Math.floor(bits.length / 8));
  for (let index = 0; index < bytes.length; index++) bytes[index] = Number.parseInt(bits.slice(index * 8, index * 8 + 8), 2);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", bytes).update(counter).digest();
  const offset = digest[digest.length - 1] & 0xf;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function currentTotp(secret) {
  const remaining = 30_000 - (Date.now() % 30_000);
  if (remaining < 3_000) await delay(remaining + 200);
  return totp(secret);
}

function wrongTotp(code) {
  return String((Number(code[0]) + 1) % 10) + code.slice(1);
}

async function expectMfaSignIn(page, next = "/dashboard") {
  const expected = next === "/dashboard"
    ? base + "/sign-in/verify"
    : base + `/sign-in/verify?next=${encodeURIComponent(next)}`;
  await page.waitForURL(expected);
  await page.getByRole("heading", { name: "Verify your sign in" }).waitFor();
  await page.getByText("Email verified · authenticator required", { exact: true }).waitFor();
  assert.ok(
    await page.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1),
    "Authenticator sign-in must fit its viewport"
  );
}

async function completeAuthenticatorSignIn(page, authenticator, next = "/dashboard", label) {
  await expectMfaSignIn(page, next);
  if (label) await page.getByLabel("Authenticator", { exact: true }).selectOption({ label });
  const validCode = await currentTotp(authenticator.secret);
  await page.getByLabel("Authenticator code").fill(wrongTotp(validCode));
  await page.getByRole("button", { name: "Verify and open workspace" }).click();
  await page.getByRole("alert").filter({
    hasText: "That authenticator code could not be verified"
  }).waitFor();
  assert.equal(
    new URL(page.url()).pathname,
    "/sign-in/verify",
    "A rejected authenticator code must keep the AAL1 session outside the workspace"
  );

  await page.getByLabel("Authenticator code").fill(await currentTotp(authenticator.secret));
  await page.getByRole("button", { name: "Verify and open workspace" }).click();
  await page.waitForURL(base + next);
}

async function enrollAuthenticator(page, label) {
  await page.getByLabel("Authenticator label").fill(label);
  await page.getByRole("button", { name: "Add authenticator" }).click();
  const secret = (await page.locator("code").innerText()).trim();
  const stepRemaining = 30_000 - (Date.now() % 30_000);
  if (stepRemaining < 3_000) await delay(stepRemaining + 200);
  const codeWindow = Math.floor(Date.now() / 30_000);
  await page.getByLabel("6-digit authenticator code").fill(totp(secret));
  await page.getByRole("button", { name: "Verify authenticator" }).click();
  await page.getByRole("status").filter({ hasText: "Authenticator verified" }).waitFor();
  await page.getByText(label, { exact: true }).waitFor();
  return { secret, codeWindow };
}

async function checkAccountPreferences(page) {
  await page.getByRole("link", { name: /Manage preferences/ }).click();
  await page.waitForURL(base + "/account/preferences");
  await page.getByRole("heading", { name: "Set defaults without giving them execution authority." }).waitFor();
  await page.getByText("Using defaults", { exact: true }).waitFor();

  await page.getByLabel("Trading style").selectOption("swing");
  await page.getByLabel("Default quantity").fill("25");
  await page.getByLabel("Risk per paper trade (%)").fill("1.25");
  await page.getByLabel("Default alert direction").selectOption("below");
  await page.getByLabel("Cash equities").check();
  await page.getByLabel("Crypto spot").check();
  await page.getByLabel("Timezone").selectOption("UTC");
  await page.getByLabel("Theme preference").selectOption("dark");
  await page.getByLabel("Price-alert notification intent").check();
  await page.getByRole("button", { name: "Save preferences" }).click();

  await page.waitForURL(base + "/account/preferences?saved=1");
  await page.getByRole("status").filter({ hasText: "Preferences saved to your signed-in account." }).waitFor();
  await page.getByText("Saved", { exact: true }).waitFor();
  assert.equal(
    await page.locator('main[data-theme="dark"]').count(),
    1,
    "Saved dark theme must apply to the protected Preferences surface."
  );
  const darkTradingSection = page.locator("section").filter({
    has: page.getByRole("heading", { name: "How you usually plan." })
  }).first();
  assert.equal(
    await darkTradingSection.evaluate((element) => getComputedStyle(element).backgroundColor),
    "rgb(33, 0, 56)",
    "Protected Preferences must render the reviewed NIVEDGE violet dark surface for an explicit dark preference."
  );
  assert.equal(await page.getByLabel("Trading style").inputValue(), "swing");
  assert.equal(await page.getByLabel("Default quantity").inputValue(), "25");
  assert.equal(await page.getByLabel("Risk per paper trade (%)").inputValue(), "1.25");
  assert.equal(await page.getByLabel("Default alert direction").inputValue(), "below");
  assert.equal(await page.getByLabel("Timezone").inputValue(), "UTC");
  assert.equal(await page.getByLabel("Theme preference").inputValue(), "dark");
  assert.ok(await page.getByLabel("Cash equities").isChecked());
  assert.ok(await page.getByLabel("Crypto spot").isChecked());
  assert.ok(await page.getByLabel("Price-alert notification intent").isChecked());

  await page.reload();
  assert.equal(await page.getByLabel("Trading style").inputValue(), "swing");
  assert.equal(await page.getByLabel("Default quantity").inputValue(), "25");
  assert.ok(await page.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Desktop account preferences must fit");

  await page.getByRole("link", { name: /Paper planner/ }).click();
  await page.waitForURL(base + "/trader?symbol=NIFTY&quantity=25#paper-trade");
  const preferencePlanner = page.getByRole("region", { name: "NIFTY paper risk calculator" });
  assert.equal(
    await preferencePlanner.getByRole("spinbutton", { name: "Quantity", exact: true }).inputValue(),
    "25",
    "Saved quantity preference must only prefill the explicit paper-planning launch."
  );

  await page.goto(base + "/account/preferences");
  await page.getByRole("link", { name: /Watchlist alert/ }).click();
  await page.waitForURL(base + "/watchlist?direction=below");
  assert.equal(
    await page.getByLabel("Condition").inputValue(),
    "below",
    "Saved alert direction must prefill the explicit Watchlist launch."
  );
  await page
    .getByRole("region", { name: "Browser alert delivery" })
    .getByText("Account preference allows price-alert notifications.", {
      exact: false,
    })
    .waitFor();

  await page.goto(base + "/account/preferences");
  await page.getByRole("link", { name: "Account overview" }).click();
  await page.waitForURL(base + "/account");
  const preferenceState = page.locator("article").filter({ hasText: "Preferences" }).first();
  await preferenceState.getByText("Saved", { exact: true }).waitFor();
  assert.equal(
    await page.locator('main[data-time-zone="UTC"]').count(),
    1,
    "Saved timezone must be consumed on the protected Account surface."
  );
  assert.equal(
    await page.locator('main[data-theme="dark"]').count(),
    1,
    "Protected Account must apply the saved dark theme."
  );
  assert.equal(
    await page.locator('main[data-theme="dark"]').evaluate((element) => getComputedStyle(element).color),
    "rgb(246, 239, 250)",
    "Protected Account dark theme must use the reviewed NIVEDGE violet dark text palette."
  );
  await page.getByText(/Account created · display timezone/).waitFor();
  await page.locator("time").filter({ hasText: "· UTC" }).waitFor();

  await page.goto(base + "/account/security");
  await page.getByRole("heading", { name: "Protect access to your research workspace." }).waitFor();
  assert.equal(
    await page.locator('main[data-theme="dark"]').count(),
    1,
    "Protected Security must apply the saved dark theme."
  );
  const darkSecurityManager = page
    .locator('div[data-theme="dark"]')
    .filter({ has: page.getByRole("heading", { name: "Login and device security" }) })
    .first();
  assert.equal(
    await darkSecurityManager.count(),
    1,
    "Security manager must receive the same saved theme scope."
  );
  assert.equal(
    await darkSecurityManager.locator("section").first().evaluate(
      (element) => getComputedStyle(element).backgroundColor
    ),
    "rgb(33, 0, 56)",
    "Nested Security controls must render the reviewed NIVEDGE violet dark surface, not a light-only panel."
  );

  await page.goto(base + "/account/preferences");
  await page.getByRole("button", { name: "Reset preferences" }).click();
  await page.waitForURL(base + "/account/preferences?reset=1");
  await page.getByRole("status").filter({ hasText: "Preferences reset to NIVEDGE defaults." }).waitFor();
  await page.getByText("Using defaults", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Trading style").inputValue(), "mixed");
  assert.equal(await page.getByLabel("Default quantity").inputValue(), "1");
  assert.equal(await page.getByLabel("Timezone").inputValue(), "Asia/Kolkata");
  assert.equal(await page.getByLabel("Theme preference").inputValue(), "system");

  await page.getByRole("link", { name: "Account overview" }).click();
  await page.waitForURL(base + "/account");
  const resetState = page.locator("article").filter({ hasText: "Preferences" }).first();
  await resetState.getByText("Defaults", { exact: true }).waitFor();
  assert.equal(
    await page.locator('main[data-time-zone="Asia/Kolkata"]').count(),
    1,
    "Reset preferences must restore the default Account display timezone."
  );
  assert.equal(
    await page.locator('main[data-theme="system"]').count(),
    1,
    "Reset preferences must restore the system theme scope."
  );
  await page.locator("time").filter({ hasText: "· Asia/Kolkata" }).waitFor();
}

async function checkAccountMarketMonitoring(page) {
  await page.evaluate(() => localStorage.setItem("nivedge.market-monitoring.v1", JSON.stringify({
    version: 1,
    instruments: ["BANKNIFTY"],
    alerts: [{
      id: "85000000-0000-4000-8000-000000000001",
      instrumentKey: "BANKNIFTY",
      direction: "above",
      target: 50000,
      enabled: true,
      createdAt: "2026-12-03T00:00:00.000Z"
    }]
  })));
  await page.goto(base + "/watchlist");
  await page.getByText("ACCOUNT-SYNCED · FOREGROUND EVALUATION", { exact: true }).waitFor();
  const notificationPanel = page.getByRole("region", { name: "Browser alert delivery" });
  await notificationPanel
    .getByText("Price-alert notification intent is off in", { exact: false })
    .waitFor();
  assert.equal(
    await notificationPanel
      .getByRole("button", { name: "Enable browser notifications" })
      .count(),
    0,
    "A signed-in account with notification intent off must not offer device notification opt-in."
  );
  await page.getByRole("button", { name: "Merge into account" }).click();
  await page.getByRole("status").filter({ hasText: "Browser watchlist and valid alerts merged into your account." }).waitFor();
  await page.getByRole("region", { name: "Saved markets" }).getByText("BANKNIFTY", { exact: true }).waitFor();
  await page.getByRole("table", { name: "Saved price alerts" }).getByText("BANKNIFTY", { exact: true }).waitFor();

  const nifty = page.locator("article").filter({
    has: page.getByRole("heading", { name: "NIFTY", exact: true })
  }).first();
  await nifty.getByRole("button", { name: "Watch", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Added to your account watchlist." }).waitFor();
  await page.reload();
  await page.getByText("ACCOUNT-SYNCED · FOREGROUND EVALUATION", { exact: true }).waitFor();
  await page.getByRole("region", { name: "Saved markets" }).getByText("NIFTY", { exact: true }).waitFor();
  assert.ok(await page.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Account monitoring must fit its viewport");
  await page.goto(base + "/account");
}

async function checkSyncedMarketMonitoring(page) {
  await page.goto(base + "/watchlist");
  await page.getByText("ACCOUNT-SYNCED · FOREGROUND EVALUATION", { exact: true }).waitFor();
  await page
    .getByRole("region", { name: "Browser alert delivery" })
    .getByText("Price-alert notification intent is off in", { exact: false })
    .waitFor();
  const saved = page.getByRole("region", { name: "Saved markets" });
  await saved.getByText("BANKNIFTY", { exact: true }).waitFor();
  await saved.getByText("NIFTY", { exact: true }).waitFor();
  await page.getByRole("table", { name: "Saved price alerts" }).getByText("BANKNIFTY", { exact: true }).waitFor();
}

async function checkAccountSecurity(page) {
  await page.getByRole("link", { name: /Manage login & devices/ }).click();
  await page.waitForURL(base + "/account/security");
  await page.getByRole("heading", { name: "Protect access to your research workspace." }).waitFor();
  assert.ok(await page.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Desktop account security must fit");

  await page.getByLabel("Authenticator label").fill("Abandoned authenticator");
  await page.getByRole("button", { name: "Add authenticator" }).click();
  await page.locator("code").waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "Protect access to your research workspace." }).waitFor();
  await page.getByLabel("Authenticator label").fill("Abandoned authenticator");
  await page.getByRole("button", { name: "Add authenticator" }).click();
  await page.getByRole("status").filter({ hasText: "Setup started" }).waitFor();
  await page.getByRole("button", { name: "Cancel setup" }).click();
  await page.getByRole("status").filter({ hasText: "Authenticator setup canceled" }).waitFor();

  await enrollAuthenticator(page, "Primary authenticator");
  const backup = await enrollAuthenticator(page, "Backup authenticator");
  await page.getByText("Authenticator verified", { exact: true }).first().waitFor();

  const otherBrowsers = page.getByRole("heading", { name: "Other browsers" }).locator("..");
  await otherBrowsers.getByRole("button", { name: "Review sign out" }).click();
  await otherBrowsers.getByRole("button", { name: "Confirm sign out" }).click();
  await page.getByRole("status").filter({ hasText: "Other browser sessions were signed out" }).waitFor();

  await page.getByRole("link", { name: "Return to Account" }).click();
  await page.waitForURL(base + "/account");
  return backup;
}

async function signOut(page) {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.waitForURL(base + "/sign-in");
  assert.ok((await page.context().cookies()).every((cookie) => !cookie.name.startsWith("sb-")));
  await page.goto(base + "/account");
  await page.waitForURL(base + "/sign-in");
  await page.goto(base + "/account/security");
  await page.waitForURL(base + "/sign-in");
  await page.goto(base + "/account/preferences");
  await page.waitForURL(base + "/sign-in");
}

const browser = await chromium.launch();
try {
  const email = newEmail();
  const desktop = await browser.newPage({ viewport: { width: 1200, height: 850 } });
  await desktop.goto(base);
  await desktop.getByRole("link", { name: "Create account", exact: true }).click();
  await desktop.waitForURL(base + "/register");
  await desktop.getByRole("link", { name: "Back to NIVEDGE", exact: true }).waitFor();
  assert.ok(await desktop.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Desktop account entry must fit");
  const code = await requestCode(desktop, email);
  const wrongCode = String((Number(code[0]) + 1) % 10) + code.slice(1);
  await verifyCode(desktop, wrongCode);
  await desktop.getByRole("alert").filter({ hasText: "That code could not be verified" }).waitFor();

  // A provider may rotate or invalidate an email OTP after a failed verify attempt.
  // Recovery must request a fresh code instead of assuming the previous secret remains valid.
  await desktop.goto(base + "/register");
  const recoveryCode = await requestCode(desktop, email);
  assert.notEqual(recoveryCode, wrongCode, "Recovery must use a freshly delivered provider code");
  await verifyCode(desktop, recoveryCode);
  await checkAccount(desktop, email);
  await desktop.getByText("Email verified", { exact: true }).first().waitFor();
  assert.equal(
    new URL(desktop.url()).pathname,
    "/dashboard",
    "An account with no enrolled factor must keep the separate email-OTP-to-Dashboard path"
  );
  console.log("Passed separate no-enrolled-factor email OTP path to Dashboard");
  await checkAccountPreferences(desktop);
  await checkAccountMarketMonitoring(desktop);
  const backupAuthenticator = await checkAccountSecurity(desktop);
  await checkAccount(desktop, email, "/account");
  await signOut(desktop);
  await desktop.close();
  console.log("Passed desktop registration, wrong code recovery, verified account, and sign-out");

  const mobile = await browser.newPage({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true });
  await mobile.goto(base + "/sign-in");
  assert.ok(await mobile.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Mobile sign-in must fit before code entry");
  await verifyCode(mobile, await requestCode(mobile, email));
  await expectMfaSignIn(mobile);

  await mobile.goto(base + "/dashboard");
  await expectMfaSignIn(mobile);
  assert.equal(
    await mobile.getByRole("heading", { name: "Your trading dashboard" }).count(),
    0,
    "AAL1 must deny Dashboard when the account has an enrolled authenticator"
  );

  await mobile.goto(base + "/admin");
  await mobile.getByRole("heading", { name: "Page not found." }).waitFor();
  assert.equal(
    await mobile.getByRole("heading", { name: "Admin console" }).count(),
    0,
    "An ordinary user must not receive owner-admin access at AAL1"
  );

  await mobile.goto(base + "/account/security");
  await mobile.getByRole("heading", { name: "Protect access to your research workspace." }).waitFor();
  assert.ok(await mobile.getByRole("button", { name: "Add authenticator" }).isDisabled(), "AAL1 must block additional enrollment");
  assert.ok(await mobile.getByRole("button", { name: "Verify this session" }).isDisabled(), "Choose a factor before verification");
  assert.ok((await mobile.getByRole("button", { name: "Review removal" }).all()).length === 2);
  for (const button of await mobile.getByRole("button", { name: "Review removal" }).all()) {
    assert.ok(await button.isDisabled(), "AAL1 must block factor removal");
  }
  const localSession = mobile.getByRole("heading", { name: "This browser" }).locator("..");
  const otherSessions = mobile.getByRole("heading", { name: "Other browsers" }).locator("..");
  const allSessions = mobile.getByRole("heading", { name: "Every browser" }).locator("..");
  assert.ok(!(await localSession.getByRole("button", { name: "Review sign out" }).isDisabled()), "Local sign-out must remain available at AAL1");
  assert.ok(await otherSessions.getByRole("button", { name: "Review sign out" }).isDisabled(), "AAL1 with MFA must block other-session revocation");
  assert.ok(await allSessions.getByRole("button", { name: "Review sign out" }).isDisabled(), "AAL1 with MFA must block global session revocation");
  const choice = mobile.getByLabel("Authenticator to verify with");
  const options = await choice.locator("option").allTextContents();
  const primary = options.find((option) => option.startsWith("Primary authenticator"));
  const backup = options.find((option) => option.startsWith("Backup authenticator"));
  assert.ok(primary && backup, "Both registered authenticators must be selectable");
  await choice.selectOption({ label: primary });
  await mobile.getByLabel("Current authenticator code").fill("123456");
  await choice.selectOption({ label: backup });
  assert.equal(await mobile.getByLabel("Current authenticator code").inputValue(), "", "Changing factors must clear the previous code");

  await mobile.goto(base + "/sign-in/verify");
  await completeAuthenticatorSignIn(mobile, backupAuthenticator, "/dashboard", "Backup authenticator");
  await checkAccount(mobile, email);
  await mobile.getByText("Authenticator verified", { exact: true }).first().waitFor();

  await mobile.goto(base + "/admin");
  await mobile.getByRole("heading", { name: "Page not found." }).waitFor();
  assert.equal(
    await mobile.getByRole("heading", { name: "Admin console" }).count(),
    0,
    "An ordinary user must not receive owner-admin access at AAL2"
  );

  await checkSyncedMarketMonitoring(mobile);
  await mobile.goto(base + "/account/preferences");
  await mobile.getByRole("heading", { name: "Set defaults without giving them execution authority." }).waitFor();
  assert.ok(await mobile.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Mobile account preferences must fit");
  await mobile.goto(base + "/account/security");
  await mobile.getByRole("heading", { name: "Protect access to your research workspace." }).waitFor();
  await mobile.getByText("Authenticator verified", { exact: true }).first().waitFor();
  const otherSessionReview = otherSessions.getByRole("button", { name: "Review sign out" });
  const allSessionReview = allSessions.getByRole("button", { name: "Review sign out" });
  await mobile.waitForFunction(
    () => [...document.querySelectorAll("button")].filter((button) => button.textContent?.includes("Review sign out") && !button.disabled).length >= 3,
    undefined,
    { timeout: 10_000 }
  );
  assert.ok(!(await otherSessionReview.isDisabled()), "AAL2 must unlock other-session revocation");
  assert.ok(!(await allSessionReview.isDisabled()), "AAL2 must unlock global session revocation");
  const removalButtons = await mobile.getByRole("button", { name: "Review removal" }).all();
  const enabledRemovalButtons = [];
  for (const button of removalButtons) if (!(await button.isDisabled())) enabledRemovalButtons.push(button);
  assert.equal(enabledRemovalButtons.length, 1, "Exactly one authenticator removal candidate must be exposed");
  const initialRemovalCard = enabledRemovalButtons[0].locator("xpath=ancestor::article[1]");
  const removedName = (await initialRemovalCard.locator("strong").innerText()).trim();
  const removalCard = mobile.locator("article").filter({
    has: mobile.getByText(removedName, { exact: true })
  }).first();
  await removalCard.getByRole("button", { name: "Review removal" }).click();
  await removalCard.getByRole("button", { name: "Confirm removal" }).click();
  await mobile.getByRole("status").filter({ hasText: "Authenticator removed" }).waitFor();
  assert.equal(await mobile.getByText(removedName, { exact: true }).count(), 0, "The serialized removal candidate must be the factor removed");
  assert.equal(await mobile.getByRole("button", { name: "Review removal" }).count(), 1, "Exactly one authenticator must remain after removal");
  await mobile.getByText("Protected as your only authenticator. Add a backup before removal.", { exact: true }).waitFor();
  assert.ok(await mobile.getByRole("button", { name: "Review removal" }).isDisabled(), "Last authenticator removal must stay blocked");
  assert.ok(await mobile.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Mobile account security must fit");
  await mobile.goto(base + "/account");
  const mainFits = await mobile.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth + 1);
  assert.ok(mainFits, "The mobile account page must fit its viewport");
  await signOut(mobile);
  console.log("Passed enrolled ordinary-user AAL1 denial, authenticator recovery, AAL2 success and admin denial");

  const owner = await browser.newPage({ viewport: { width: 1200, height: 850 } });
  await owner.goto(base + "/register");
  await verifyCode(owner, await requestCode(owner, adminEmail));
  await checkAccount(owner, adminEmail);
  await owner.goto(base + "/admin");
  await owner.getByRole("heading", { name: "Admin console" }).waitFor();
  await owner.getByText("Verified administrator", { exact: true }).waitFor();
  await owner.getByText("Email verified", { exact: true }).waitFor();

  await owner.goto(base + "/account/security");
  const ownerAuthenticator = await enrollAuthenticator(owner, "Owner authenticator");
  await owner.goto(base + "/account");
  await signOut(owner);

  await owner.goto(base + "/sign-in?next=%2Fadmin");
  await verifyCode(owner, await requestCode(owner, adminEmail));
  await expectMfaSignIn(owner, "/admin");
  await owner.goto(base + "/admin");
  await expectMfaSignIn(owner, "/admin");
  assert.equal(
    await owner.getByRole("heading", { name: "Admin console" }).count(),
    0,
    "Owner-admin entry must remain denied at AAL1 after authenticator enrollment"
  );
  await completeAuthenticatorSignIn(owner, ownerAuthenticator, "/admin");
  await owner.getByRole("heading", { name: "Admin console" }).waitFor();
  await owner.getByText(adminEmail, { exact: true }).waitFor();
  await owner.getByText("Authenticator verified", { exact: true }).waitFor();
  await owner.goto(base + "/account");
  await signOut(owner);
  await owner.close();
  console.log("Passed owner-admin allowlist protection, AAL1 denial and AAL2 access");
} finally {
  await browser.close();
}

