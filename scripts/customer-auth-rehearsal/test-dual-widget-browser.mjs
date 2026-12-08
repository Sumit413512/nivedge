import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const tools = process.env.NIVEDGE_REHEARSAL_BROWSER_TOOLS;
assert.ok(tools && isAbsolute(tools), "Use the existing isolated Chromium tools directory.");
const { chromium } = createRequire(join(tools, "package.json"))("playwright");
const sourceFiles = [
  "src/app/(customer-auth)/turnstile.tsx",
  "src/app/(customer-auth)/email-code-form.tsx",
  "src/app/(customer-auth)/account.module.css",
  "src/modules/identity/turnstile-contract.ts",
  "src/modules/identity/customer-auth-return.ts",
  "src/modules/identity/customer-auth.ts",
];

const fakeWidget = [
  "const active = new Map(); const removed = []; let next = 0;",
  "window.replayRemovedChallengeCallbacks = () => removed.forEach(fn => fn());",
  "window.turnstile = {",
  "  render(container, options) {",
  "    const id = ++next; const provider = options.action === 'customer_otp_provider';",
  "    const name = provider ? 'provider' : 'app';",
  "    const field = document.createElement('input'); field.type = 'hidden';",
  "    field.name = options['response-field-name']; container.append(field);",
  "    const complete = () => { field.value = 'synthetic-' + name + '-' + id; options.callback(field.value); };",
  "    const button = (text, fn) => {",
  "      const control = document.createElement('button'); control.type = 'button';",
  "      control.textContent = text; control.addEventListener('click', fn); container.append(control);",
  "    };",
  "    button('Complete ' + name + ' proof', complete);",
  "    button('Expire ' + name + ' proof', () => options['expired-callback']());",
  "    button('Fail ' + name + ' proof', () => options['error-callback']());",
  "    active.set(String(id), { container, complete }); return String(id);",
  "  },",
  "  remove(id) { const widget = active.get(id); if (!widget) return;",
  "    removed.push(widget.complete); widget.container.replaceChildren(); active.delete(id);",
  "  },",
  "};",
].join("\n");

async function reservePort() {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((done, fail) => socket.close(error => error ? fail(error) : done()));
  return port;
}

const directory = await mkdtemp(join(tmpdir(), "nivedge-dual-widget-"));
let web;
let browser;
let output = "";
try {
  for (const file of sourceFiles) {
    await mkdir(join(directory, dirname(file)), { recursive: true });
    await copyFile(join(root, file), join(directory, file));
  }
  await symlink(resolve(root, "node_modules"), join(directory, "node_modules"), "dir");
  await writeFile(join(directory, "package.json"), JSON.stringify({ name: "nivedge-synthetic-dual-widget", private: true, dependencies: { next: "*", react: "*", "react-dom": "*" }, devDependencies: { typescript: "*", "@types/node": "*", "@types/react": "*" } }));
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({ compilerOptions: { jsx: "preserve", paths: { "@/*": ["./src/*"] } } }));
  await writeFile(join(directory, "src/app/layout.tsx"), [
    'import type { ReactNode } from "react";',
    'export default function Layout({ children }: { children: ReactNode }) {',
    '  return <html lang="en"><body>{children}</body></html>;',
    '}',
  ].join("\n"));
  await writeFile(join(directory, "src/app/page.tsx"), [
    'import { EmailCodeForm } from "./(customer-auth)/email-code-form";',
    'export default function Page() {',
    '  return <main><h1>Synthetic dual widget rehearsal</h1>',
    '    <EmailCodeForm intent="register" returnTo="/account" challenges={{',
    '      mode: "dual", appSiteKey: "synthetic-app-widget", providerSiteKey: "synthetic-provider-widget",',
    '    }} />',
    '  </main>;',
    '}',
  ].join("\n"));
  await writeFile(join(directory, "src/app/(customer-auth)/actions.ts"), [
    '"use server";',
    'import type { EmailCodeIntent, EmailCodeState } from "@/modules/identity/customer-auth";',
    'import { customerAuthResponseField, providerOtpResponseField } from "@/modules/identity/turnstile-contract";',
    'export async function sendEmailCode(_intent: EmailCodeIntent, previous: EmailCodeState, form: FormData): Promise<EmailCodeState> {',
    '  const appProof = form.get(customerAuthResponseField);',
    '  const providerProof = form.get(providerOtpResponseField);',
    '  const email = form.get("email");',
    '  if (typeof email !== "string" || !String(appProof).startsWith("synthetic-app-") || !String(providerProof).startsWith("synthetic-provider-")) throw new Error("Fixture did not receive the independent proofs.");',
    '  return previous.step === "code" && !previous.error',
    '    ? { step: "code", email, error: "Synthetic resend rejected. Try fresh checks." }',
    '    : { step: "code", email };',
    '}',
    'export async function verifyEmailCode(previous: EmailCodeState, _form: FormData): Promise<EmailCodeState> { return previous; }',
  ].join("\n"));

  const port = await reservePort();
  const base = "http://127.0.0.1:" + port;
  web = spawn(process.execPath, [resolve(root, "node_modules/next/dist/bin/next"), "dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: directory,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const stream of [web.stdout, web.stderr]) {
    stream.on("data", data => { output = (output + data).slice(-12_000); });
  }
  for (let tries = 0; tries < 60; tries++) {
    assert.equal(web.exitCode, null, "The synthetic app exited before it was ready.");
    const response = await fetch(base, { signal: AbortSignal.timeout(2_000) }).catch(() => null);
    if (response?.ok) break;
    assert.ok(tries < 59, "The synthetic app did not become ready.");
    await delay(500);
  }

  browser = await chromium.launch({ headless: true });
  for (const [label, viewport] of [
    ["desktop", { width: 1280, height: 900 }],
    ["mobile", { width: 390, height: 844 }],
  ]) {
    const page = await browser.newPage({ viewport, isMobile: label === "mobile", hasTouch: label === "mobile" });
    try {
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin === base) return route.continue();
        if (url.href === "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit") {
          return route.fulfill({ body: fakeWidget, contentType: "application/javascript" });
        }
        return route.abort();
      });
      await page.goto(base);
      await page.getByLabel("Email address").fill("widget@example.invalid");
      const app = page.getByRole("group", { name: "Nivedge security check" });
      const provider = page.getByRole("group", { name: "Email provider security check" });
      const completeApp = app.getByRole("button", { name: "Complete app proof" });
      const completeProvider = provider.getByRole("button", { name: "Complete provider proof" });
      const send = page.getByRole("button", { name: "Send email code" });
      const retry = page.getByRole("button", { name: "Retry security checks" });
      const alert = page.getByRole("alert").filter({ hasText: "A security check expired or failed" });
      await completeApp.waitFor();
      await completeProvider.waitFor();
      assert.equal(await send.isDisabled(), true, label + ": submit starts disabled");
      await completeApp.click();
      assert.equal(await send.isDisabled(), true, label + ": app proof alone must not enable submit");
      await completeProvider.click();
      await page.waitForFunction(() => Array.from(document.querySelectorAll("button")).some(button => button.textContent === "Send email code" && !button.disabled));
      assert.equal(await send.isEnabled(), true, label + ": both proofs enable submit");

      await provider.getByRole("button", { name: "Expire provider proof" }).click();
      await alert.waitFor();
      await app.waitFor({ state: "detached" });
      await provider.waitFor({ state: "detached" });
      await page.evaluate(async () => {
        window.replayRemovedChallengeCallbacks();
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      assert.equal(await send.isDisabled(), true, label + ": stale callbacks cannot re-enable submit");
      await retry.click();
      await completeProvider.click();
      assert.equal(await send.isDisabled(), true, label + ": provider proof alone must not enable submit after retry");
      await completeApp.click();
      await send.click();
      await page.getByLabel("Email code").waitFor();
      const resend = page.getByRole("button", { name: "Send a new code" });
      assert.equal(await resend.isDisabled(), true, label + ": resend starts with a fresh pair");
      await completeApp.click();
      await provider.getByRole("button", { name: "Fail provider proof" }).click();
      await alert.waitFor();
      assert.equal(await resend.isDisabled(), true, label + ": failed provider proof clears both");
      await retry.click();
      await completeProvider.click();
      assert.equal(await resend.isDisabled(), true, label + ": cleared app proof is still required");
      await completeApp.click();
      await resend.click();
      await page.getByRole("alert").filter({ hasText: "Synthetic resend rejected." }).waitFor();
      assert.equal(await resend.isDisabled(), true, label + ": rejected resend needs a new pair");
      await completeApp.click();
      await completeProvider.click();
      await resend.click();
      await page.getByRole("alert").filter({ hasText: "Synthetic resend rejected." }).waitFor({ state: "detached" });
      assert.equal(await resend.isDisabled(), true, label + ": successful resend consumed the synthetic pair");
      assert.equal(await page.locator("main").evaluate(main => main.scrollWidth <= main.clientWidth), true, label + ": form must not overflow");
      console.log("Synthetic dual Turnstile UI passed: " + label);
    } finally {
      await page.close();
    }
  }
} catch (error) {
  if (output) console.error(output);
  throw error;
} finally {
  await browser?.close();
  if (web && web.exitCode === null && web.signalCode === null) {
    const exited = once(web, "exit");
    web.kill("SIGTERM");
    const stopped = await Promise.race([exited.then(() => true), delay(3_000, false)]);
    if (!stopped) {
      web.kill("SIGKILL");
      await exited;
    }
  }
  await rm(directory, { recursive: true, force: true });
}
