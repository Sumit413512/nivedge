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

async function stableTotpCode(secret) {
  while (Date.now() % 30000 > 24000) {
    await delay(500);
  }
  return totpCode(secret);
}

function totpCode(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const normalized = secret.trim().replace(/=+$/,"").toUpperCase();
  assert.match(normalized, /^[A-Z2-7]{16,128}$/, "Expected valid transient TOTP setup secret");
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of normalized) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  const code = (mac.readUInt32BE(offset) & 0x7fffffff) % 1000000;
  return String(code).padStart(6, "0");
}

async function exerciseAccountSecurity(page) {
  await page.getByRole("heading", { name: "Protect your NIVEDGE account" }).waitFor();
  await page.getByText("Email verification code", { exact: true }).waitFor();
  await page.getByText("No authenticator app is set up yet.", { exact: true }).waitFor();

  await page.getByRole("button", { name: "Add authenticator", exact: true }).click();
  await page.getByText("Authenticator setup code", { exact: true }).waitFor();
  const secret = (await page.locator("code").first().textContent())?.trim() ?? "";
  assert.ok(secret, "Expected transient authenticator setup secret");
  await page.getByLabel("6-digit authenticator code").fill(await stableTotpCode(secret));
  await page.getByRole("button", { name: "Verify app", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Authenticator verified." }).waitFor();
  await page.getByText("2-step verification", { exact: true }).first().waitFor();

  const otherSessions = page.getByText("Other sessions", { exact: true }).locator("..");
  await otherSessions.getByRole("button", { name: "Review", exact: true }).click();
  await otherSessions.getByRole("button", { name: "Confirm", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Other devices were signed out." }).waitFor();

  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Confirm remove", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Authenticator removed." }).waitFor();
  await page.getByText("No authenticator app is set up yet.", { exact: true }).waitFor();
}

async function checkAccount(page, email) {
  await page.waitForURL(base + "/account");
  await page.getByRole("heading", { name: "Your account" }).waitFor();
  await page.getByText(email, { exact: true }).waitFor();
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
  await exerciseAccountSecurity(desktop);
  await signOut(desktop);
  await desktop.close();
  console.log("Passed desktop registration, wrong code recovery, verified account, TOTP/session security controls, factor removal, and sign-out");

  const mobile = await browser.newPage({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true });
  await mobile.goto(base + "/sign-in");
  assert.ok(await mobile.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), "Mobile sign-in must fit before code entry");
  await verifyCode(mobile, await requestCode(mobile, email));
  await checkAccount(mobile, email);
  await mobile.getByRole("heading", { name: "Protect your NIVEDGE account" }).waitFor();
  const mainFits = await mobile.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth + 1);
  assert.ok(mainFits, "The mobile account page must fit its viewport");
  await signOut(mobile);
  console.log("Passed returning-user sign-in and sign-out at a mobile viewport");
} finally {
  await browser.close();
}

