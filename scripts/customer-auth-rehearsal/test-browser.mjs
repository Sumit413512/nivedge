import assert from "node:assert/strict";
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
  await page.getByText("Paper-only", { exact: true }).waitFor();
  await page.getByText("Not connected", { exact: true }).waitFor();
  await page.getByRole("link", { name: /Open Markets/ }).waitFor();
  await page.getByRole("link", { name: /Paper Trades & journal/ }).waitFor();
  assert.ok(await page.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Account command centre must fit its viewport");
  const sessionCookies = (await page.context().cookies()).filter((cookie) => cookie.name.startsWith("sb-"));
  assert.ok(sessionCookies.length > 0, "Expected an actual session cookie");
  assert.ok(sessionCookies.every((cookie) => cookie.httpOnly && cookie.sameSite === "Lax"));
}

async function signOut(page) {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.waitForURL(base + "/sign-in");
  assert.ok((await page.context().cookies()).every((cookie) => !cookie.name.startsWith("sb-")));
  await page.goto(base + "/account");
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
  await verifyCode(desktop, code);
  await checkAccount(desktop, email);
  await signOut(desktop);
  await desktop.close();
  console.log("Passed desktop registration, wrong code recovery, verified account, and sign-out");

  const mobile = await browser.newPage({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true });
  await mobile.goto(base + "/sign-in");
  assert.ok(await mobile.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Mobile sign-in must fit before code entry");
  await verifyCode(mobile, await requestCode(mobile, email));
  await checkAccount(mobile, email);
  const mainFits = await mobile.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth + 1);
  assert.ok(mainFits, "The mobile account page must fit its viewport");
  await signOut(mobile);
  console.log("Passed returning-user sign-in and sign-out at a mobile viewport");
} finally {
  await browser.close();
}

