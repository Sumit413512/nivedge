import { readFileSync } from "node:fs";

function read(path) { return readFileSync(path, "utf8"); }
function assert(condition, message) { if (!condition) { console.error(message); process.exit(1); } }

const rootProxy = read("src/proxy.ts");
const supabaseProxy = read("src/lib/supabase/proxy.ts");
const authContext = read("src/modules/identity/auth-context.ts");
const authenticationEvidence = read("src/modules/identity/authentication-evidence.ts");
const capabilities = read("src/modules/identity/capabilities.ts");
const stepUp = read("src/modules/identity/step-up-policy.ts");
const authorization = read("src/modules/identity/authorization.ts");
const totpClient = read("src/modules/identity/totp-mfa-client.ts");
const authMethods = read("src/modules/identity/auth-methods.ts");
const sessionSecurity = read("src/modules/identity/session-security-client.ts");
const accountSecurity = read("src/components/account/account-security-panel.tsx");
const accountSecurityManager = read("src/components/account/account-security-manager.tsx");

assert(supabaseProxy.includes("auth.getClaims()"), "Supabase proxy must verify claims during session refresh.");
assert(authContext.includes("auth.getClaims()"), "Server identity resolver must verify claims.");
assert(!supabaseProxy.includes("auth.getSession()") && !authContext.includes("auth.getSession()"), "Server identity boundaries must not trust getSession().");
assert(/private, no-store/.test(supabaseProxy), "Auth/session responses must be private and non-cacheable.");
assert(!/SUPABASE_(SECRET|SERVICE_ROLE)/.test(supabaseProxy + authContext + authenticationEvidence + stepUp + authorization + totpClient + sessionSecurity), "Auth foundation must not depend on privileged Supabase keys.");
for (const prefix of ["/app/", "/account/", "/settings/", "/broker/", "/paper/", "/execution/", "/expert/", "/admin/"]) assert(rootProxy.includes(prefix), `Proxy matcher is missing protected surface ${prefix}`);
for (const capability of ["broker.connect", "execution.confirm_live", "compliance.approve_expert"]) assert(capabilities.includes(`\"${capability}\"`), `Capability contract missing ${capability}`);

assert(authContext.includes("parseSignedAuthenticationEvidence"), "Verified identity must use the shared signed-authentication evidence parser.");
assert(authenticationEvidence.includes("claims.amr") && authenticationEvidence.includes("Array.isArray(claims.amr)"),
  "Signed authentication evidence must preserve and validate AMR.");
assert(authenticationEvidence.includes("claims.amr.length > 32") && authenticationEvidence.includes("return null"),
  "Malformed or oversized signed AMR evidence must fail closed.");
assert(stepUp.includes('assuranceLevel: "aal2"') && stepUp.includes('authenticationMethod: "totp"'), "High-risk step-up must retain AAL2/TOTP.");
assert(!stepUp.includes("claims.iat"), "Step-up freshness must not trust JWT iat.");
assert(/"execution\.confirm_live"[\s\S]*?maxAgeSeconds:\s*300/.test(stepUp), "Live execution confirmation must require TOTP within 5 minutes.");
for (const capability of ["expert.publish_research", "broker.connect", "broker.disconnect", "execution.confirm_live", "compliance.approve_expert", "compliance.suspend_expert", "performance.publish_claim"]) assert(stepUp.includes(`\"${capability}\"`), `Step-up policy missing high-risk capability ${capability}`);
assert(!/"execution\.create_intent"\s*:/.test(stepUp), "Draft execution intent must not be confused with live-confirm step-up.");
assert(stepUp.includes("clockSkewToleranceSeconds = 30"), "Step-up timestamp validation must retain bounded clock skew.");

assert(authorization.includes("class DenyAllCapabilityResolver") && /class DenyAllCapabilityResolver[\s\S]*?return false/.test(authorization), "Authorization safe default must deny.");
const authorizeCapabilityBody = authorization.match(/export async function authorizeCapability\([\s\S]*?\n}\n\nexport async function authorizeCurrentRequest/)?.[0] ?? "";
const allowIndex = authorizeCapabilityBody.indexOf("resolver.can");
const denyIndex = authorizeCapabilityBody.indexOf("AuthorizationDeniedError");
const stepUpIndex = authorizeCapabilityBody.indexOf("requireStepUp(");
assert(allowIndex >= 0 && denyIndex > allowIndex && stepUpIndex > denyIndex, "Resource capability denial must occur before step-up prompting.");
assert(!/user_metadata/i.test(authorization), "Authorization must not trust editable user metadata.");

for (const operation of ["mfa.enroll", "mfa.challenge", "mfa.verify", "mfa.unenroll", "mfa.listFactors", "mfa.getAuthenticatorAssuranceLevel"]) assert(totpClient.includes(operation), `TOTP client is missing ${operation}.`);
assert(/factorType:\s*"totp"/.test(totpClient), "TOTP enrollment must not drift to another factor type.");
assert(/\^\\d\{6\}\$/.test(totpClient), "TOTP code must be six digits.");
for (const forbidden of ["console.", "localStorage", "sessionStorage", "service_role", "sb_secret_"]) assert(!totpClient.includes(forbidden), `TOTP material must not use forbidden sink ${forbidden}.`);
assert(/never itself Nivedge authorization evidence/i.test(totpClient), "TOTP verification must retain the server authorization boundary.");
assert(/explicit UI confirmation/i.test(totpClient), "TOTP factor removal must retain explicit-confirmation boundary.");

assert(/configuredPrimaryAuthMethods:\s*readonly PrimaryAuthMethodDescriptor\[\]\s*=\s*\[\]/.test(authMethods), "Primary auth methods must remain unconfigured until verified.");
for (const hardcodedSignIn of ["signInWithPassword", "signInWithOtp", "signInWithOAuth", "signInWithSSO", "signInWithPasskey", "signInAnonymously"]) assert(!authMethods.includes(hardcodedSignIn), `Primary auth configuration must not hard-code ${hardcodedSignIn}.`);
for (const scope of ['"local"', '"others"', '"global"']) assert(sessionSecurity.includes(scope), `Session revocation is missing scope ${scope}.`);
assert(sessionSecurity.includes("auth.signOut({ scope })"), "Session revocation must use explicit Supabase sign-out scope.");
for (const forbidden of ["access_token", "refresh_token", "console.", "localStorage", "sessionStorage"]) assert(!sessionSecurity.includes(forbidden), `Session security helper must not expose token sink ${forbidden}.`);
assert(accountSecurity.includes("No sign-in method is available yet."), "Account security UI must disclose unresolved primary access methods in simple language.");
assert(accountSecurity.includes("Signing out devices always requires your confirmation."), "Account security UI must not turn session sign-out into an implicit action.");
assert(accountSecurityManager.includes("beginTotpEnrollment") && accountSecurityManager.includes("verifyTotpChallenge"), "Account security manager must use the approved TOTP adapter flow.");
assert(accountSecurityManager.includes("pendingFactorRemoval") && accountSecurityManager.includes("Confirm remove"), "TOTP factor removal must require a second explicit confirmation.");
for (const scope of ["local", "others", "global"]) assert(accountSecurityManager.includes(`["${scope}"`) || accountSecurityManager.includes(`"${scope}"`), `Account security manager missing visible session scope ${scope}.`);
assert(accountSecurityManager.includes("pendingRevocation") && accountSecurityManager.includes("Review"), "Session sign-out must require review before confirmation.");
for (const forbidden of ["localStorage", "sessionStorage", "console.", "fetch(", "access_token", "refresh_token"]) assert(!accountSecurityManager.includes(forbidden), `Account security manager must not use forbidden secret/session sink ${forbidden}.`);
assert(accountSecurityManager.includes("Keep this setup code private") && accountSecurityManager.includes("not available in the live product yet"), "Account security manager must disclose private authenticator setup material and the current environment gate.");

console.log("Auth foundation checks passed: verified claims, default-deny authorization, TOTP/AAL2, provider-neutral access methods and scoped session security are intact.");
