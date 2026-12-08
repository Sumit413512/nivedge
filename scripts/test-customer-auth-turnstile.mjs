import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const contract = readFileSync("src/modules/identity/turnstile-contract.ts", "utf8");
const verifier = readFileSync("src/modules/identity/turnstile-server.ts", "utf8");
const client = readFileSync("src/app/(customer-auth)/turnstile.tsx", "utf8");
const actions = readFileSync("src/app/(customer-auth)/actions.ts", "utf8");
const gate = readFileSync("src/modules/identity/customer-auth-server.ts", "utf8");
const form = readFileSync("src/app/(customer-auth)/email-code-form.tsx", "utf8");

assert.ok(
  contract.includes('customerAuthTurnstileAction = "customer_auth"'),
  "Customer auth Turnstile action must remain explicit and shared."
);

for (const required of [
  "https://challenges.cloudflare.com/turnstile/v0/siteverify",
  "NIVEDGE_TURNSTILE_SECRET_KEY",
  "AbortSignal.timeout(5_000)",
  "result.success === true",
  "result.hostname?.toLowerCase()",
  "result.action === customerAuthTurnstileAction",
  'cache: "no-store"'
]) {
  assert.ok(verifier.includes(required), `Turnstile verifier is missing: ${required}`);
}

assert.ok(
  gate.includes("isProductionTurnstileConfigured()"),
  "Production customer auth must remain fail-closed without a Turnstile secret."
);

assert.ok(
  client.includes("customerAuthTurnstileAction") &&
    client.includes('action={customerAuthTurnstileAction}'),
  "Browser challenge action must match the server verification contract."
);

const verificationIndex = actions.indexOf("const captchaToken = await resolveCustomerOtpCaptcha");
const otpIndex = actions.indexOf("signInWithOtp");
assert.ok(
  verificationIndex >= 0 && otpIndex > verificationIndex,
  "Turnstile verification must happen before Supabase sends an OTP."
);

assert.ok(
  gate.includes("getLoopbackCustomerAuthRehearsal(host)") &&
    gate.includes('mode: "loopback-single"') &&
    actions.includes("resolveCustomerOtpCaptcha(form, config.challenges.mode") &&
    actions.includes('options: { shouldCreateUser: intent === "register", captchaToken }'),
  "Disposable auth rehearsal compatibility must remain explicit."
);

assert.ok(
  (client.match(/<Script\b/g) ?? []).length === 1 &&
    client.includes('challenges.mode === "dual"') &&
    client.includes("responseName={customerAuthResponseField}") &&
    client.includes("responseName={providerOtpResponseField}") &&
    client.includes("Retry security checks") &&
    client.includes("aria-label={label}"),
  "One script must render independently labeled, separately named challenges with a fresh-pair retry."
);
for (const required of [
  "key={challengeVersion}", "key={resendChallengeVersion}",
  "disabled={sending || !challengeReady}", "disabled={sending || !resendChallengeReady}",
]) {
  assert.ok(form.includes(required), `Auth send/resend challenge gate missing: ${required}`);
}

for (const forbidden of [
  "console.log",
  "localStorage",
  "sessionStorage",
  "NEXT_PUBLIC_TURNSTILE_SECRET",
  "NEXT_PUBLIC_NIVEDGE_TURNSTILE_SECRET"
]) {
  assert.ok(
    !verifier.includes(forbidden) && !actions.includes(forbidden),
    `Customer auth must not expose or persist Turnstile secrets: ${forbidden}`
  );
}

console.log(
  "Customer auth Turnstile checks passed: production secret gate, server-side Siteverify, hostname/action binding and OTP ordering are intact."
);
