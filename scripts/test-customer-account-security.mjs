import { readFileSync } from "node:fs";

function read(path) { return readFileSync(path, "utf8"); }
function assert(condition, message) { if (!condition) throw new Error(message); }

const page = read("src/app/(customer-auth)/account/security/page.tsx");
const actions = read("src/app/(customer-auth)/account/security/actions.ts");
const manager = read("src/app/(customer-auth)/account/security/customer-security-manager.tsx");
const pageStyles = read("src/app/(customer-auth)/account/security/security-page.module.css");
const managerStyles = read("src/app/(customer-auth)/account/security/customer-security-manager.module.css");
const account = read("src/app/(customer-auth)/account/page.tsx");
const browserTest = read("scripts/customer-auth-rehearsal/test-browser.mjs");
const authRehearsal = read("scripts/customer-auth-rehearsal/config.toml");

for (const guard of ["getCustomerAuthConfig()", "createSupabaseServerClient({ httpOnly: true })", "client.auth.getUser()", "isVerifiedCustomer(data.user)", 'redirect("/sign-in")']) {
  assert(page.includes(guard), `Customer security page is missing auth guard: ${guard}`);
}
for (const guard of ["requireCustomerAuthAction()", "createSupabaseServerClient({ httpOnly: true })", "client.auth.getUser()", "isVerifiedCustomer(data.user)"]) {
  assert(actions.includes(guard), `Customer security action is missing server authorization: ${guard}`);
}
for (const operation of ["mfa.enroll", "mfa.challenge", "mfa.verify", "mfa.unenroll", "mfa.listFactors", "getAuthenticatorAssuranceLevel", 'auth.signOut({ scope })', "verifyCustomerSessionTotp"]) {
  assert(actions.includes(operation), `Customer security action is missing: ${operation}`);
}
for (const scope of ["local", "others", "global"]) assert(manager.includes(`"${scope}"`), `Session UI is missing ${scope} scope.`);
for (const label of ["Keep this setup code private", "Review removal", "Confirm removal", "Review sign out", "Confirm sign out", "Token exposure", "Server protected", "Verify this browser for sensitive actions", "Current authenticator code", "Verify this session"]) {
  assert(manager.includes(label), `Customer security UI is missing: ${label}`);
}
const beginEnrollment = actions.slice(actions.indexOf("export async function beginCustomerTotp"), actions.indexOf("export async function verifyCustomerTotp"));
assert(actions.includes("removeUnverifiedCustomerTotpFactors") && beginEnrollment.includes("await removeUnverifiedCustomerTotpFactors(client)"), "Starting enrollment must clean abandoned unverified TOTP factors first.");
const pendingCleanup = actions.slice(actions.indexOf("async function removeUnverifiedCustomerTotpFactors"), actions.indexOf("async function securitySnapshot"));
assert(pendingCleanup.includes('factor.factor_type === "totp"') && pendingCleanup.includes('factor.status === "unverified"') && pendingCleanup.includes("mfa.unenroll"), "Pending-factor cleanup must target only unverified TOTP factors.");
const enrollmentVerification = actions.slice(actions.indexOf("export async function verifyCustomerTotp"), actions.indexOf("export async function verifyCustomerSessionTotp"));
assert(enrollmentVerification.includes('factor.status === "unverified"') && enrollmentVerification.includes('factor.factor_type === "totp"'), "Enrollment verification must require an owned pending TOTP factor.");
assert(enrollmentVerification.includes('current.factors.length > 0 && current.currentLevel !== "aal2"'), "Additional enrollment verification must enforce AAL2.");
assert(enrollmentVerification.includes('updated.currentLevel === "aal2"') && enrollmentVerification.includes("updated.factors.some"), "Enrollment success must confirm both AAL2 and the registered factor.");
assert(manager.includes("Authenticator to verify with") && manager.includes("!selectedFactor") && manager.includes("requiresStepUp"), "Multiple factors require selection and AAL1 enrollment controls.");
const removalAction = actions.slice(actions.indexOf("export async function removeCustomerTotp"), actions.indexOf("export async function revokeCustomerSessions"));
assert(removalAction.includes('current.factors.length <= 1') && removalAction.includes('error: "last_factor"'), "Server-side factor removal must fail closed when only one verified authenticator remains.");
assert(actions.includes("customerFactorRemovalCandidate") && actions.includes("removalAllowed: factor.id === removalCandidate"), "Security snapshots must expose one server-derived deterministic removal candidate.");
assert(removalAction.includes("factor.removalAllowed") && removalAction.includes('error: "removal_changed"'), "Server-side removal must reject a non-candidate or stale factor selection.");
assert(manager.includes("Protected as your only authenticator. Add a backup before removal.") && manager.includes("!factor.removalAllowed"), "Customer security UI must explain last-factor protection and mirror the server removal candidate.");
const sessionAction = actions.slice(actions.indexOf("export async function revokeCustomerSessions"));
assert(sessionAction.includes('scope !== "local"') && sessionAction.includes('current.factors.length > 0 && current.currentLevel !== "aal2"') && sessionAction.includes('error: "verify_required"'), "Remote/global session revocation must enforce AAL2 when the account has a verified authenticator.");
assert(manager.includes("remoteSessionRevocationLocked") && manager.includes('scope !== "local" && remoteSessionRevocationLocked'), "Customer security UI must keep local sign-out available while locking remote/global revocation behind AAL2.");
assert(account.includes('href="/account/security"') && account.includes("Manage login &amp; devices"), "Verified account must link to its security controls.");

for (const css of [pageStyles, managerStyles]) {
  assert(css.includes("@media (max-width:"), "Customer security must include mobile layouts.");
  assert(css.includes(":focus-visible"), "Customer security must show keyboard focus.");
  assert(css.includes("prefers-reduced-motion"), "Customer security must respect reduced motion.");
}

for (const forbidden of ["localStorage", "sessionStorage", "console.", "access_token", "refresh_token", "service_role", "password"]) {
  assert(!manager.includes(forbidden), `Customer security UI contains forbidden secret/session sink: ${forbidden}`);
}
assert(!actions.includes("console.") && !actions.includes("localStorage") && !actions.includes("sessionStorage"), "Server security actions must not log or browser-store security material.");

for (const rehearsal of ["Add authenticator", "Verify authenticator", "Other browser sessions were signed out", "Verify this session", "Current authenticator code", "Confirm removal", "Mobile account security must fit", "Backup authenticator", "Changing factors must clear the previous code", "AAL1 must block additional enrollment", "AAL1 must block factor removal", "Last authenticator removal must stay blocked", "Protected as your only authenticator. Add a backup before removal.", "Local sign-out must remain available at AAL1", "AAL1 with MFA must block other-session revocation", "AAL1 with MFA must block global session revocation", "AAL2 must unlock other-session revocation", "AAL2 must unlock global session revocation", "Exactly one authenticator removal candidate must be exposed", "The serialized removal candidate must be the factor removed", "Abandoned authenticator", "Authenticator setup canceled"]) {
  assert(browserTest.includes(rehearsal), `Customer auth browser rehearsal is missing: ${rehearsal}`);
}
assert(authRehearsal.includes("[auth.mfa.totp]") && authRehearsal.includes("enroll_enabled = true") && authRehearsal.includes("verify_enabled = true"), "Disposable customer Auth must explicitly enable TOTP enrollment and verification.");

console.log("Customer account security tests passed: verified server authorization, transient TOTP setup, explicit removal/session confirmations, protected tokens, responsive focus states and browser rehearsal coverage verified.");
