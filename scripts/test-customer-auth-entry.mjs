import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-auth-entry-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, [
    "src/modules/identity/customer-auth-return.ts",
    "src/modules/identity/customer-auth.ts",
    "src/modules/identity/turnstile-contract.ts",
    "src/modules/identity/admin-access.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--types", "node",
    "--typeRoots", resolve("node_modules/@types"),
    "--skipLibCheck",
    "--strict",
    "--ignoreConfig"
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });

  assert.equal(
    compiled.status,
    0,
    "Customer auth entry compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const {
    defaultCustomerReturnPath,
    parseCustomerReturnPath,
    customerAuthHref
  } = require(join(temp, "modules/identity/customer-auth-return.js"));
  const {
    parseNivedgeAdminEmails,
    isNivedgeAdminEmail
  } = require(join(temp, "modules/identity/admin-access.js"));

  const {
    matchesAcceptedProductionAuthProject,
    matchesDesignatedProductionAuthProjectForAcceptance,
    parseCustomerAuthAcceptanceEmails,
    isCustomerAuthAcceptanceEmail,
  } = require(join(temp, "modules/identity/customer-auth.js"));
  const {
    customerAuthResponseField, providerOtpResponseField,
    isDistinctProductionProviderSiteKey, resolveCustomerOtpCaptcha,
  } = require(join(temp, "modules/identity/turnstile-contract.js"));
  const appSiteKey = "app-widget-site-key";
  assert.equal(isDistinctProductionProviderSiteKey("provider-widget-site-key", appSiteKey), true);
  for (const key of [undefined, "", appSiteKey, " invalid ", "1x00000000000000000000AA"]) {
    assert.equal(isDistinctProductionProviderSiteKey(key, appSiteKey), false);
  }

  const proofForm = (app, provider) => {
    const form = new FormData();
    for (const token of app) form.append(customerAuthResponseField, token);
    for (const token of provider) form.append(providerOtpResponseField, token);
    return form;
  };
  const calls = [];
  const appVerifier = async (token) => {
    calls.push(token);
    return token === "app-proof";
  };
  const dualCases = [
    [[], ["provider-proof"]],
    [["app-proof"], []],
    [["app-proof"], ["app-proof"]],
    [["app-proof", "app-proof"], ["provider-proof"]],
    [["app-proof"], ["provider-proof", "provider-proof"]],
    [["app-proof"], [" "]],
    [["app-proof"], ["x".repeat(2049)]],
    [[new Blob(["invalid"])], ["provider-proof"]],
  ];
  for (const [app, provider] of dualCases) {
    assert.equal(await resolveCustomerOtpCaptcha(proofForm(app, provider), "dual", appVerifier), null);
  }
  assert.deepEqual(calls, []);
  assert.equal(await resolveCustomerOtpCaptcha(
    proofForm(["app-proof"], ["provider-proof"]), "dual", appVerifier
  ), "provider-proof");
  assert.deepEqual(calls, ["app-proof"], "Siteverify must see only the app proof.");
  assert.equal(await resolveCustomerOtpCaptcha(
    proofForm(["rejected-app-proof"], ["provider-proof"]), "dual", appVerifier
  ), null);
  assert.deepEqual(calls, ["app-proof", "rejected-app-proof"]);
  assert.equal(await resolveCustomerOtpCaptcha(
    proofForm(["loopback-dummy"], []), "loopback-single", appVerifier
  ), "loopback-dummy");
  assert.equal(await resolveCustomerOtpCaptcha(
    proofForm(["loopback-dummy"], ["unexpected"]), "loopback-single", appVerifier
  ), null);
  assert.deepEqual(calls, ["app-proof", "rejected-app-proof"], "Loopback never redeems its native proof in Siteverify.");

  const productionReadiness = JSON.parse(readFileSync("config/production-auth-readiness.json", "utf8"));
  const ref = "abcdefghijklmnopqrst";
  const candidate = `https://${ref}.supabase.co`;
  const accepted = {
    ...productionReadiness,
    production_auth_approved: true,
    provider_otp_captcha_verified: true,
    production_supabase_designated: true,
    production_supabase_state: "accepted_bound",
    production_supabase_project_ref: ref
  };
  assert.equal(matchesAcceptedProductionAuthProject(candidate, accepted), true);
  assert.equal(matchesAcceptedProductionAuthProject(candidate + "/", accepted), true);
  const acceptanceBound = {
    ...productionReadiness,
    production_auth_approved: false,
    provider_otp_captcha_verified: false,
    production_supabase_designated: true,
    production_supabase_state: "acceptance_bound",
    production_supabase_project_ref: ref
  };
  assert.equal(matchesDesignatedProductionAuthProjectForAcceptance(candidate, acceptanceBound), true);
  assert.equal(matchesDesignatedProductionAuthProjectForAcceptance(candidate + "/", acceptanceBound), true);
  for (const readiness of [
    { ...acceptanceBound, production_auth_approved: true },
    { ...acceptanceBound, production_supabase_designated: false },
    { ...acceptanceBound, production_supabase_state: "designated_unbound" },
    { ...acceptanceBound, production_supabase_state: "accepted_bound" },
    { ...acceptanceBound, production_supabase_project_ref: null },
    { ...acceptanceBound, schema: "unknown" }
  ]) {
    assert.equal(matchesDesignatedProductionAuthProjectForAcceptance(candidate, readiness), false);
  }
  assert.deepEqual(
    parseCustomerAuthAcceptanceEmails(" ordinary@example.com, OWNER@NIVEDGE.NET,ordinary@example.com,invalid "),
    ["ordinary@example.com", "owner@nivedge.net"]
  );
  assert.equal(
    isCustomerAuthAcceptanceEmail("OWNER@NIVEDGE.NET", "ordinary@example.com,owner@nivedge.net"),
    true
  );
  assert.equal(
    isCustomerAuthAcceptanceEmail("unapproved@example.com", "ordinary@example.com,owner@nivedge.net"),
    false
  );
  for (const readiness of [
    { ...accepted, production_auth_approved: false },
    { ...accepted, provider_otp_captcha_verified: false },
    { ...accepted, provider_otp_captcha_verified: undefined },
    { ...accepted, provider_otp_captcha_verified: "true" },
    { ...accepted, production_supabase_designated: false },
    { ...accepted, production_supabase_state: "designated_unbound" },
    { ...accepted, production_supabase_state: "acceptance_bound" },
    { ...accepted, production_supabase_project_ref: null },
    { ...accepted, schema: "unknown" }
  ]) {
    assert.equal(matchesAcceptedProductionAuthProject(candidate, readiness), false);
  }
  for (const url of [
    undefined, "https://bbbbbbbbbbbbbbbbbbbb.supabase.co",
    candidate + "/auth/v1", candidate + "?x=1", candidate.replace("https", "http")
  ]) {
    assert.equal(matchesAcceptedProductionAuthProject(url, accepted), false);
  }
  for (const forbidden of productionReadiness.forbidden_project_refs) {
    assert.equal(matchesAcceptedProductionAuthProject(`https://${forbidden}.supabase.co`, {
      ...accepted,
      production_supabase_project_ref: forbidden
    }), false);
  }
  const authServer = readFileSync("src/modules/identity/customer-auth-server.ts", "utf8");
  assert.ok(authServer.includes("matchesAcceptedProductionAuthProject("));
  for (const required of [
    "matchesDesignatedProductionAuthProjectForAcceptance(",
    'process.env.NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED === "true"',
    'process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED !== "true"',
    'normalizedHost === "nivedge.net"',
    "parseCustomerAuthAcceptanceEmails(process.env.NIVEDGE_AUTH_ACCEPTANCE_EMAILS).length > 0",
    'accessMode: protectedAcceptance ? "protected-acceptance" : "production"',
    "registrationEnabled: !protectedAcceptance",
  ]) {
    assert.ok(authServer.includes(required), `Protected acceptance server gate missing: ${required}`);
  }

  assert.deepEqual(
    parseNivedgeAdminEmails(" sumit@nivedge.net, SUMIT@nivedge.net ,invalid "),
    ["sumit@nivedge.net"],
    "Admin allowlist must normalize, validate and deduplicate configured emails."
  );
  assert.equal(
    isNivedgeAdminEmail("SUMIT@NIVEDGE.NET", "sumit@nivedge.net"),
    true,
    "Configured verified admin email must match case-insensitively."
  );
  assert.equal(
    isNivedgeAdminEmail("other@nivedge.net", "sumit@nivedge.net"),
    false,
    "Unconfigured customer email must never receive admin entry."
  );

  assert.equal(defaultCustomerReturnPath, "/dashboard");
  for (const unsafe of [
    "https://evil.example/path",
    "//evil.example/path",
    "\\\\evil.example",
    "/sign-in",
    "/register?next=%2Fmarkets",
    "/api/private",
    "/development",
    "/%2Fevil.example",
    "/%5Cevil.example",
    "/markets%0d%0aLocation:%20https://evil.example"
  ]) {
    assert.equal(
      parseCustomerReturnPath(unsafe),
      "/dashboard",
      `Unsafe auth return path must fail closed: ${unsafe}`
    );
  }

  const safe = "/markets/equities?exchange=NSE&symbol=INFY#chart";
  assert.equal(parseCustomerReturnPath(safe), safe);
  assert.equal(
    customerAuthHref("sign-in", safe),
    "/sign-in?next=" + encodeURIComponent(safe)
  );
  assert.equal(customerAuthHref("register", "/dashboard"), "/register");

  const entry = readFileSync(
    "src/app/(customer-auth)/account-entry.tsx",
    "utf8"
  );
  const form = readFileSync(
    "src/app/(customer-auth)/email-code-form.tsx",
    "utf8"
  );
  const actions = readFileSync(
    "src/app/(customer-auth)/actions.ts",
    "utf8"
  );
  const header = readFileSync("src/components/site-header.tsx", "utf8");
  const sessionRoute = readFileSync("src/app/api/account/session/route.ts", "utf8");
  const proxy = readFileSync("src/proxy.ts", "utf8");
  const adminPage = readFileSync("src/app/(customer-auth)/admin/page.tsx", "utf8");
  const adminServer = readFileSync("src/modules/identity/admin-access-server.ts", "utf8");
  const accountPage = readFileSync("src/app/(customer-auth)/account/page.tsx", "utf8");

  assert.ok(
    !entry.includes("nivedge.net") &&
      entry.includes("Account access is not enabled on this environment yet."),
    "Auth fallback must not claim an unverified production domain."
  );

  for (const required of [
    "parseCustomerReturnPath(returnTo)",
    'customerAuthHref("sign-in", safeReturnTo)',
    'customerAuthHref("register", safeReturnTo)',
    "redirect(safeReturnTo)"
  ]) {
    assert.ok(entry.includes(required), `Auth entry routing missing: ${required}`);
  }

  for (const required of [
    'name="next"',
    "Send a new code",
    "Use another email",
    "resendChallengeReady",
    "Turnstile",
    "Repeated requests may be rate-limited."
  ]) {
    assert.ok(form.includes(required), `OTP recovery flow missing: ${required}`);
  }

  assert.ok(
    actions.includes('parseCustomerReturnPath(form.get("next"))'),
    "OTP verification must validate its post-auth return path."
  );
  for (const required of [
    'config.accessMode === "protected-acceptance"',
    'intent !== "sign-in"',
    "isCustomerAuthAcceptanceEmail(email, process.env.NIVEDGE_AUTH_ACCEPTANCE_EMAILS)",
    "This protected acceptance session is limited to approved existing test accounts.",
  ]) {
    assert.ok(actions.includes(required), `Protected acceptance action boundary missing: ${required}`);
  }
  assert.ok(
    entry.includes('config?.accessMode === "protected-acceptance"') &&
      entry.includes("Registration remains closed") &&
      entry.includes("Public registration remains disabled.") &&
      entry.includes("!protectedAcceptance && ("),
    "Protected acceptance UI must be sign-in only and keep registration visibly closed."
  );
  assert.ok(
    header.includes("authSuffix") &&
      header.includes("encodeURIComponent(authReturnTo)") &&
      header.includes("Create account") &&
      header.includes('fetch("/api/account/session"') &&
      header.includes("customerAuthEnabled") &&
      header.includes("customerRegistrationEnabled") &&
      header.includes("customerRegistrationEnabled && (") &&
      header.includes('process.env.NEXT_PUBLIC_APP_ENV === "nivedge-product-rehearsal"') &&
      header.includes("if (!customerAuthEnabled || isolatedProductRehearsal) return;") &&
      header.includes("signedIn ? (") &&
      header.includes('href="/dashboard"') &&
      header.includes('className="register-link">Dashboard</Link>'),
    "Site header must preserve product context and render mutually exclusive signed-in/signed-out account navigation."
  );

  for (const required of [
    '"Cache-Control": "private, no-store"',
    '"Vary": "Cookie"',
    "getCustomerAuthConfig()",
    "client.auth.getUser()",
    "isVerifiedCustomer(data.user)"
  ]) {
    assert.ok(
      sessionRoute.includes(required),
      `Session-status endpoint missing private auth boundary: ${required}`
    );
  }
  assert.ok(
    proxy.includes("hasSupabasePublicConfig()") &&
      proxy.includes("if (!hasSupabasePublicConfig()) return NextResponse.next({ request });"),
    "Proxy must avoid turning an undesignated Supabase environment into a site-wide runtime error."
  );

  for (const forbidden of ["data.user.email", "access_token", "refresh_token", "console."]) {
    assert.ok(
      !sessionRoute.includes(forbidden),
      `Session-status endpoint must not expose private identity material: ${forbidden}`
    );
  }

  assert.ok(
    adminServer.includes("process.env.NIVEDGE_ADMIN_EMAILS") &&
      adminPage.includes("getCustomerAuthConfig()") &&
      adminPage.includes("client.auth.getUser()") &&
      adminPage.includes("isVerifiedCustomer(data.user)") &&
      adminPage.includes("isConfiguredNivedgeAdminEmail(data.user.email)") &&
      adminPage.includes('redirect("/sign-in?next=%2Fadmin")') &&
      accountPage.includes('href="/admin"') &&
      accountPage.includes("isAdmin ? ("),
    "Admin console must be server-authorized, fail closed and visible only to the configured verified administrator."
  );

  console.log(
    "Customer auth entry tests passed: safe return routing, protected sign-in-only acceptance, admin boundary and fresh CAPTCHA recovery controls verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
