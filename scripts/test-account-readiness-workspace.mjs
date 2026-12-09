import { readFileSync } from "node:fs";

function read(path) { return readFileSync(path, "utf8"); }
function assert(condition, message) { if (!condition) throw new Error(message); }

const account = read("src/app/(customer-auth)/account/page.tsx");
const dashboardRoute = read("src/app/dashboard/page.tsx");
const accountStyles = read("src/app/(customer-auth)/account.module.css");
const brokers = read("src/app/brokers/page.tsx");
const brokerReadiness = read("src/modules/brokers/public-provider-readiness.ts");
const brokerAuthorization = read("src/modules/brokers/provider-authorization-url.ts");
const brokerStyles = read("src/app/brokers/brokers-page.module.css");
const security = read("src/app/security/page.tsx");
const publicBoundary = read("src/modules/market-data/public-market-boundary.ts");
const preferences = read("src/modules/identity/customer-preferences.ts");
const preferencesPage = read("src/app/(customer-auth)/account/preferences/page.tsx");
const accountSecurityPage = read("src/app/(customer-auth)/account/security/page.tsx");
const accountSectionNav = read("src/components/account-section-nav.tsx");
const accountSectionStyles = read("src/components/account-section-nav.module.css");

for (const contract of ["getCustomerAuthConfig()", "createSupabaseServerClient({ httpOnly: true })", "client.auth.getUser()", "isVerifiedCustomer(data.user)", 'redirect("/sign-in")', "signOutCustomer"]) {
  assert(account.includes(contract), `Account authentication contract is missing: ${contract}`);
}
for (const status of ["Verified email", "Account scoped", "Market data", "Broker", "Execution", "Preferences"]) {
  assert(account.includes(status), `Account readiness is missing: ${status}`);
}
for (const sharedState of [
  "publicMarketBoundary.marketData.accountStatus",
  "publicMarketBoundary.marketData.accountDetail",
  "publicMarketBoundary.brokerAccess.accountStatus",
  "publicMarketBoundary.brokerAccess.accountDetail",
  "publicMarketBoundary.execution.accountStatus",
  "publicMarketBoundary.execution.accountDetail"
]) {
  assert(account.includes(sharedState), `Account readiness is not consuming shared state: ${sharedState}`);
}
for (const currentBoundary of [
  "Public + gated",
  "Crypto spot + perpetual + FX reference active; Indian derivatives feed gated",
  "Provider-gated",
  "Paper-first",
  "No live broker order submission"
]) {
  assert(publicBoundary.includes(currentBoundary), `Shared public boundary is missing: ${currentBoundary}`);
}
for (const destination of ['href="/markets"', 'href="/options"', 'href="/research"', 'href="/trader#paper-trade"', 'href="/paper-trades"', 'href="/watchlist"', 'href="/strategies"', 'href="/brokers"', 'href="/security"', 'href="/learn"', 'href="/account/preferences"']) {
  assert(account.includes(destination), `Account command centre is missing ${destination}.`);
}
assert(
  dashboardRoute.includes('export { metadata, default } from "../(customer-auth)/account/page";'),
  "Dashboard route must reuse the protected signed-in workspace without duplicating authorization logic."
);
assert(
  account.includes("Your trading dashboard") &&
    account.includes("Follow one workflow from market discovery to review.") &&
    account.includes("Everything else stays one click away."),
  "Signed-in workspace must present a clear dashboard-led workflow."
);
assert(
  accountSectionNav.includes("Account workspace") &&
    accountSectionNav.includes("Dashboard → settings → security") &&
    accountSectionNav.includes('href="/dashboard"') &&
    accountSectionNav.includes('href="/account/preferences"') &&
    accountSectionNav.includes('href="/account/security"') &&
    accountSectionNav.includes('href="/security"') &&
    accountSectionNav.includes('aria-current={current === "dashboard" ? "page"') &&
    accountSectionNav.includes('aria-current={current === "preferences" ? "page"') &&
    accountSectionNav.includes('aria-current={current === "security" ? "page"'),
  "Signed-in account navigation must connect Dashboard, Preferences, Login & Devices and Trust & Safety."
);
assert(
  account.includes('<AccountSectionNav current="dashboard" extended={extendedAccountFeaturesEnabled} />') &&
    preferencesPage.includes('<AccountSectionNav current="preferences" extended />') &&
    accountSecurityPage.includes('<AccountSectionNav current="security" extended />'),
  "Every signed-in account surface must use the shared account-section navigation."
);
assert(
  accountSectionStyles.includes("@media (max-width: 560px)") &&
    accountSectionStyles.includes("overflow-x: auto") &&
    accountSectionStyles.includes(":focus-visible") &&
    accountSectionStyles.includes("prefers-reduced-motion"),
  "Account-section navigation must stay mobile-safe, keyboard-visible and reduced-motion aware."
);
assert(
  account.includes("hasCustomerPreferencesMetadata") &&
    account.includes("Account-scoped planning defaults") &&
    preferences.includes('customerPreferencesMetadataKey = "nivedge_preferences"'),
  "Account readiness must expose the validated account preference state."
);
for (const provider of ["Zerodha Kite Connect", "Upstox", "DhanHQ Partner"]) {
  assert(brokerReadiness.includes(provider), `Broker readiness is missing ${provider}.`);
}
for (const boundary of ["App credentials required", "Business onboarding paused", "Partner onboarding required"]) {
  assert(brokerReadiness.includes(boundary), `Broker activation boundary is missing: ${boundary}`);
}
for (const boundary of ["Broker credentials", "Not provisioned here", "Live order submission", "Provider login", "Server token exchange"]) {
  assert(brokers.includes(boundary), `Broker boundary is missing: ${boundary}`);
}
assert(brokerAuthorization.includes("https://api.upstox.com/v2/login/authorization/dialog") &&
  brokerAuthorization.includes("https://kite.zerodha.com/connect/login"),
  "Broker authorization plumbing must stay pinned to reviewed official login hosts.");
for (const boundary of [
  "publicMarketBoundary.marketData.status",
  "publicMarketBoundary.brokerAccess.status",
  "publicMarketBoundary.execution.status",
  "publicMarketBoundary.operatingSummary",
  "Source-limited",
  "private and no-store"
]) {
  assert(security.includes(boundary), `Trust page is missing: ${boundary}`);
}
for (const stale of ["Live feed not enabled", "No licensed live feed", "<strong>Not connected</strong>", "<strong>Paper-only</strong>"]) {
  assert(!account.includes(stale) && !security.includes(stale), `Readiness surfaces retain stale capability language: ${stale}`);
}
for (const css of [accountStyles, brokerStyles]) {
  assert(css.includes("@media (max-width:"), "Readiness workspace must include responsive layouts.");
  assert(css.includes(":focus-visible"), "Readiness workspace must expose visible keyboard focus.");
  assert(css.includes("prefers-reduced-motion"), "Readiness workspace must respect reduced motion.");
  assert(css.includes("font-variant-numeric: tabular-nums"), "Readiness sequences must align numeric labels.");
}

const presentation = [account, brokers, brokerReadiness, brokerAuthorization].join("\n");
for (const forbidden of ['type="password"', "client_secret", "access_token", "submitOrder(", ".insert(", ".update(", ".delete("]) {
  assert(!presentation.includes(forbidden), `Readiness presentation contains an unsafe behavior: ${forbidden}`);
}
assert(!brokers.includes("<button"), "Unavailable broker providers must not expose fake connect controls.");

console.log("Account readiness tests passed: verified-account contract, scoped storage language, broker boundaries, connected navigation, responsive focus states and no fake activation controls verified.");
