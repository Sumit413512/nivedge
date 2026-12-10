import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-customer-mfa-sign-in-"));

try {
  const tsc = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compiled = spawnSync(tsc, [
    "src/modules/identity/customer-auth-return.ts",
    "src/modules/identity/customer-mfa-sign-in.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--types", "node",
    "--typeRoots", resolve("node_modules/@types"),
    "--skipLibCheck",
    "--strict",
    "--ignoreConfig",
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  assert.equal(compiled.status, 0, `Customer MFA sign-in compilation failed.\n${compiled.stdout ?? ""}${compiled.stderr ?? ""}`);

  const require = createRequire(import.meta.url);
  const {
    customerMfaSignInHref,
    customerSessionNeedsMfa,
    parseCustomerAssuranceLevel,
    parseCustomerMfaFactorId,
    parseCustomerTotpCode,
  } = require(join(temp, "modules/identity/customer-mfa-sign-in.js"));

  assert.equal(parseCustomerAssuranceLevel("aal1"), "aal1");
  assert.equal(parseCustomerAssuranceLevel("aal2"), "aal2");
  assert.equal(parseCustomerAssuranceLevel("AAL2"), null);
  assert.equal(customerSessionNeedsMfa({ currentLevel: "aal1", nextLevel: "aal2", verifiedFactorCount: 1 }), true);
  for (const state of [
    { currentLevel: "aal2", nextLevel: "aal2", verifiedFactorCount: 1 },
    { currentLevel: "aal1", nextLevel: "aal1", verifiedFactorCount: 1 },
    { currentLevel: "aal1", nextLevel: "aal2", verifiedFactorCount: 0 },
    { currentLevel: null, nextLevel: null, verifiedFactorCount: 1 },
  ]) assert.equal(customerSessionNeedsMfa(state), false);

  assert.equal(parseCustomerMfaFactorId("factor_123-ABC"), "factor_123-ABC");
  for (const invalid of [null, "", "factor with spaces", "../factor", "x".repeat(201)]) {
    assert.equal(parseCustomerMfaFactorId(invalid), null);
  }
  assert.equal(parseCustomerTotpCode("123456"), "123456");
  for (const invalid of [null, "12345", "1234567", "12a456", " 12 3456 "]) {
    assert.equal(parseCustomerTotpCode(invalid), null);
  }
  assert.equal(customerMfaSignInHref("/dashboard"), "/sign-in/verify");
  assert.equal(
    customerMfaSignInHref("/research?symbol=BANKNIFTY"),
    "/sign-in/verify?next=%2Fresearch%3Fsymbol%3DBANKNIFTY"
  );
  assert.equal(customerMfaSignInHref("https://evil.example"), "/sign-in/verify");

  const actions = readFileSync("src/app/(customer-auth)/actions.ts", "utf8");
  const entry = readFileSync("src/app/(customer-auth)/account-entry.tsx", "utf8");
  const verifyPage = readFileSync("src/app/(customer-auth)/sign-in/verify/page.tsx", "utf8");
  const verifyForm = readFileSync("src/app/(customer-auth)/sign-in/verify/authenticator-sign-in-form.tsx", "utf8");
  const dashboard = readFileSync("src/app/(customer-auth)/account/page.tsx", "utf8");
  const admin = readFileSync("src/app/(customer-auth)/admin/page.tsx", "utf8");

  for (const source of [actions, entry, verifyPage, dashboard, admin]) {
    assert.ok(source.includes("getAuthenticatorAssuranceLevel"), "Every protected entry must inspect signed provider assurance.");
    assert.ok(source.includes("mfa.listFactors"), "Every protected entry must inspect owned verified factors.");
  }
  for (const required of [
    "client.auth.mfa.challenge({ factorId })",
    "client.auth.mfa.verify({",
    "parseCustomerMfaFactorId",
    "parseCustomerTotpCode",
    'parseCustomerAssuranceLevel(assurance.data.currentLevel) !== "aal2"',
  ]) assert.ok(actions.includes(required), `MFA completion action missing: ${required}`);
  assert.ok(actions.includes('client.auth.signOut({ scope: "local" })'), "OTP sign-in must fail closed if provider assurance cannot be inspected.");
  assert.ok(verifyPage.includes("isCustomerAuthIdentityAllowedForRuntime"), "MFA page must preserve protected-acceptance cohort authorization.");
  assert.ok(verifyForm.includes('autoComplete="one-time-code"') && verifyForm.includes('pattern="[0-9]{6}"'), "MFA form must expose a bounded accessible OTP input.");
  assert.ok(!verifyForm.includes("localStorage") && !verifyForm.includes("sessionStorage"), "MFA sign-in must not persist codes in browser storage.");
  assert.ok(admin.includes('customerMfaSignInHref("/admin")'), "Admin entry must route an enrolled lower-assurance session through MFA.");
  assert.ok(dashboard.includes('customerMfaSignInHref("/dashboard")'), "Dashboard entry must route an enrolled lower-assurance session through MFA.");

  console.log("Customer MFA sign-in tests passed: safe return routing, owned-factor validation, AAL2 confirmation and dashboard/admin step-up gates verified.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
