import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");

const authServer = read("src/modules/identity/customer-auth-server.ts");
const entry = read("src/app/(customer-auth)/account-entry.tsx");
const account = read("src/app/(customer-auth)/account/page.tsx");
const admin = read("src/app/(customer-auth)/admin/page.tsx");
const securityPage = read("src/app/(customer-auth)/account/security/page.tsx");
const securityActions = read("src/app/(customer-auth)/account/security/actions.ts");
const preferencesPage = read("src/app/(customer-auth)/account/preferences/page.tsx");
const preferencesActions = read("src/app/(customer-auth)/account/preferences/actions.ts");
const sessionRoute = read("src/app/api/account/session/route.ts");
const acceptanceRoute = read("src/app/api/account/acceptance-state/route.ts");
const watchlistActions = read("src/app/watchlist/actions.ts");
const watchlistServer = read("src/modules/watchlists/account-market-monitoring-server.ts");

assert.ok(
  authServer.includes("isCustomerAuthIdentityAllowedForRuntime") &&
    authServer.includes('config.accessMode !== "protected-acceptance"') &&
    authServer.includes("isCustomerAuthAcceptanceEmail(email, process.env.NIVEDGE_AUTH_ACCEPTANCE_EMAILS)"),
  "Protected acceptance must enforce the server-side acceptance cohort on active sessions."
);

assert.ok(
  authServer.includes("areExtendedCustomerAccountFeaturesEnabled") &&
    authServer.includes('return config.accessMode !== "protected-acceptance"'),
  "Protected acceptance must keep unrelated private account features closed."
);

for (const [path, source] of [
  ["account entry", entry],
  ["account page", account],
  ["admin page", admin],
  ["security page", securityPage],
  ["security actions", securityActions],
  ["preferences page", preferencesPage],
  ["preferences actions", preferencesActions],
  ["session route", sessionRoute],
  ["watchlist actions", watchlistActions],
  ["watchlist account server", watchlistServer],
]) {
  assert.ok(
    source.includes("isCustomerAuthIdentityAllowedForRuntime"),
    `${path} must enforce the protected acceptance session cohort.`
  );
}

assert.ok(
  admin.includes("isConfiguredNivedgeAdminEmail(data.user.email)") &&
    admin.indexOf("isCustomerAuthIdentityAllowedForRuntime") <
      admin.indexOf("isConfiguredNivedgeAdminEmail(data.user.email)"),
  "Admin access must require acceptance-cohort authorization before the separate admin allowlist."
);

for (const required of [
  '"nivedge-protected-auth-acceptance/v1"',
  'config.accessMode !== "protected-acceptance"',
  '"Cache-Control": "private, no-store"',
  '"Vary": "Cookie"',
  '"X-Robots-Tag": "noindex, nofollow"',
  "isCustomerAuthIdentityAllowedForRuntime",
  "isConfiguredNivedgeAdminEmail",
  "registrationEnabled: config.registrationEnabled",
  'process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED === "true"',
]) {
  assert.ok(
    acceptanceRoute.includes(required),
    `Acceptance evidence endpoint missing: ${required}`
  );
}

assert.ok(
  acceptanceRoute.includes('status: 404') &&
    acceptanceRoute.includes('{ available: false }') &&
    acceptanceRoute.includes("admin: acceptedIdentity && isConfiguredNivedgeAdminEmail(data.user?.email)"),
  "Acceptance evidence must disappear outside acceptance mode and admin=true must require both accepted identity and admin allowlist."
);

for (const forbidden of [
  '"email":',
  "email:",
  "access_token",
  "refresh_token",
  "user.id",
  "user_id",
  "console.",
]) {
  assert.ok(
    !acceptanceRoute.includes(forbidden),
    `Acceptance evidence endpoint must not expose private identity material: ${forbidden}`
  );
}

assert.ok(
  sessionRoute.includes("const authenticated =") &&
    sessionRoute.includes("isCustomerAuthIdentityAllowedForRuntime(data.user?.email, config)"),
  "Public session-status must not report a non-cohort protected-acceptance session as authenticated."
);

assert.ok(
  entry.includes("isCustomerAuthIdentityAllowedForRuntime(data.user?.email, config)"),
  "Account entry must not redirect a non-cohort protected-acceptance session into private pages."
);

for (const [path, source] of [
  ["security page", securityPage],
  ["security actions", securityActions],
  ["preferences page", preferencesPage],
  ["preferences actions", preferencesActions],
  ["watchlist actions", watchlistActions],
  ["watchlist account server", watchlistServer],
]) {
  assert.ok(
    source.includes("areExtendedCustomerAccountFeaturesEnabled"),
    `${path} must stay closed during protected acceptance.`
  );
}

assert.ok(
  account.includes("areExtendedCustomerAccountFeaturesEnabled(config)") &&
    account.includes("Identity verification only.") &&
    account.includes("account-backed watchlist writes stay closed"),
  "Account UI must disclose the identity-only protected acceptance boundary."
);

console.log(
  "Protected Auth session boundary passed: acceptance cohort is enforced across private reads, mutations, admin entry and PII-free evidence."
);
