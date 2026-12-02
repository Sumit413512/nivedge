import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";
import { isAbsolute } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { getCode, newEmail } from "./mailbox.mjs";

const base = "http://127.0.0.1:55535";
const toolsDirectory = process.env.NIVEDGE_REHEARSAL_BROWSER_TOOLS;
assert.ok(toolsDirectory && isAbsolute(toolsDirectory), "Provide the isolated browser tools directory");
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

async function checkAccount(page, email) {
  await page.waitForURL(base + "/account");
  await page.getByRole("heading", { name: "Your account" }).waitFor();
  await page.getByText(email, { exact: true }).waitFor();
  await page.getByRole("heading", { name: "Know what is active before you act." }).waitFor();
  await page.getByText("Public + gated", { exact: true }).waitFor();
  await page.getByText("Provider-gated", { exact: true }).waitFor();
  await page.getByText("Paper-first", { exact: true }).waitFor();
  await page.getByRole("link", { name: /Open Markets/ }).waitFor();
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
}

const browser = await chromium.launch();
try {
  const email = newEmail();
  const desktop = await browser.newPage({ viewport: { width: 1200, height: 850 } });
  await desktop.goto(base);
  await desktop.getByRole("link", { name: "Register", exact: true }).click();
  await desktop.waitForURL(base + "/register");
  await desktop.getByRole("link", { name: "Back to Markets", exact: true }).waitFor();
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
  const backupAuthenticator = await checkAccountSecurity(desktop);
  await checkAccount(desktop, email);
  await signOut(desktop);
  await desktop.close();
  console.log("Passed desktop registration, wrong code recovery, verified account, and sign-out");

  const mobile = await browser.newPage({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true });
  await mobile.goto(base + "/sign-in");
  assert.ok(await mobile.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Mobile sign-in must fit before code entry");
  await verifyCode(mobile, await requestCode(mobile, email));
  await checkAccount(mobile, email);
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
  const nextWindow = (backupAuthenticator.codeWindow + 1) * 30_000 + 200;
  if (Date.now() < nextWindow) await delay(nextWindow - Date.now());
  const remaining = 30_000 - (Date.now() % 30_000);
  if (remaining < 3_000) await delay(remaining + 200);
  await mobile.getByLabel("Current authenticator code").fill(totp(backupAuthenticator.secret));
  await mobile.getByRole("button", { name: "Verify this session" }).click();
  await mobile.getByRole("status").filter({ hasText: "This browser is now verified" }).waitFor();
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
  console.log("Passed returning-user sign-in and sign-out at a mobile viewport");
} finally {
  await browser.close();
}

