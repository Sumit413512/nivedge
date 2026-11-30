import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(path, "utf8");
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const account = read("src/app/(customer-auth)/account/page.tsx");
const manager = read("src/components/account/account-security-manager.tsx");
const accountStyles = read("src/app/(customer-auth)/account.module.css");
const rehearsal = read("scripts/customer-auth-rehearsal/test-browser.mjs");
const rehearsalConfig = read("scripts/customer-auth-rehearsal/config.toml");
const architecture = read("docs/04-architecture/14_ACCOUNT_SECURITY_AUTH_METHOD_GATE_V0_1.md");

const configIndex = account.indexOf("const authConfig = await getCustomerAuthConfig()");
const notFoundIndex = account.indexOf("if (!authConfig) notFound()");
const identityIndex = account.indexOf("client.auth.getUser()");
const managerIndex = account.indexOf("<AccountSecurityManager");

assert(configIndex >= 0 && notFoundIndex > configIndex, "Customer account security must remain behind the verified customer-auth config gate.");
assert(identityIndex > notFoundIndex && managerIndex > identityIndex, "Account security must render only after server-side customer identity verification.");
assert(account.includes('primaryMethods={[{ kind: "email_otp", label: "Email verification code" }]}'), "Customer account security must disclose the verified email-OTP primary method.");
assert(account.includes('signedOutPath="/sign-in"'), "Customer session revocation must return to the customer sign-in route.");
assert(account.includes("getSupabasePublicConfig()"), "Mounted customer security controls must use the validated public Supabase configuration.");
assert(!account.includes("configuredPrimaryAuthMethods"), "Route-specific verified customer auth must not mutate/use the unresolved global provider list.");

assert(
  manager.includes("Keep this setup code private") &&
  manager.includes("They do not enable market data, broker access or live order submission."),
  "Mounted account security must preserve TOTP-secret and non-broker boundaries."
);
for (const forbidden of ["localStorage", "sessionStorage", "console.", "fetch(", "access_token", "refresh_token"]) {
  assert(!manager.includes(forbidden), `Account security manager contains forbidden secret/session sink: ${forbidden}`);
}

assert(rehearsalConfig.includes("[auth.mfa.totp]") && rehearsalConfig.includes("enroll_enabled = true") && rehearsalConfig.includes("verify_enabled = true"), "Customer Auth rehearsal must explicitly enable TOTP enrollment and verification.");
for (const behavior of [
  "exerciseAccountSecurity",
  "Add authenticator",
  "Authenticator setup code",
  "6-digit authenticator code",
  "Authenticator verified.",
  "Other sessions",
  "Other devices were signed out.",
  "Confirm remove",
  "Authenticator removed."
]) {
  assert(rehearsal.includes(behavior), `Customer Auth browser rehearsal is missing security behavior: ${behavior}`);
}
assert(rehearsal.includes('createHmac("sha1"'), "Customer Auth browser rehearsal must generate a real TOTP from transient enrollment material.");
for (const forbidden of ["console.log(secret", "console.error(secret", "localStorage", "sessionStorage"]) {
  assert(!rehearsal.includes(forbidden), `Customer Auth rehearsal must not expose transient TOTP material: ${forbidden}`);
}

assert(accountStyles.includes(".accountPage") && accountStyles.includes("920px"), "Customer account security workspace must use a wider responsive account shell.");
assert(!accountStyles.includes(".page button {"), "Generic account button styling must not override the mounted security manager controls.");
assert(accountStyles.includes(".securityWorkspace") && accountStyles.includes(".signOutForm button"), "Customer account must style security workspace and sign-out separately.");

assert(
  architecture.includes("may mount only when the route has passed the verified customer-auth configuration gate") &&
  architecture.includes("provider-neutral global `configuredPrimaryAuthMethods` source contract remains empty") &&
  architecture.includes("real TOTP enrollment/verification, scoped session revocation and factor removal"),
  "Architecture must document the gated customer security mount and real rehearsal boundary."
);

console.log(
  "Customer account security source contract passed: verified-config/identity gating, email-OTP disclosure, TOTP/session controls, transient-secret safety, responsive styling and rehearsal coverage verified."
);
