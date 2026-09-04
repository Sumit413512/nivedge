import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(path, "utf8");
}

function assert(condition, message) {
  if (!condition) {
    console.error(message);
    process.exit(1);
  }
}

const rootProxy = read("proxy.ts");
const supabaseProxy = read("src/lib/supabase/proxy.ts");
const authContext = read("src/modules/identity/auth-context.ts");
const capabilities = read("src/modules/identity/capabilities.ts");
const stepUp = read("src/modules/identity/step-up-policy.ts");
const authorization = read("src/modules/identity/authorization.ts");
const totpClient = read("src/modules/identity/totp-mfa-client.ts");

assert(supabaseProxy.includes("auth.getClaims()"), "Supabase proxy must verify claims during session refresh.");
assert(authContext.includes("auth.getClaims()"), "Server identity resolver must verify claims.");
assert(!supabaseProxy.includes("auth.getSession()"), "Proxy must not trust getSession() for identity.");
assert(!authContext.includes("auth.getSession()"), "Server identity resolver must not trust getSession().");
assert(/private, no-store/.test(supabaseProxy), "Auth/session responses must be private and non-cacheable.");
assert(!/SUPABASE_(SECRET|SERVICE_ROLE)/.test(supabaseProxy + authContext + stepUp + authorization + totpClient), "Auth foundation must not depend on privileged Supabase keys.");
for (const prefix of ["/app/", "/account/", "/settings/", "/broker/", "/paper/", "/execution/", "/expert/", "/admin/"]) {
  assert(rootProxy.includes(prefix), `Proxy matcher is missing protected surface ${prefix}`);
}
for (const capability of ["broker.connect", "execution.confirm_live", "compliance.approve_expert"]) {
  assert(capabilities.includes(`\"${capability}\"`), `Capability contract missing ${capability}`);
}

assert(authContext.includes("claims.amr"), "Verified identity must preserve signed AMR authentication-method evidence.");
assert(stepUp.includes('assuranceLevel: "aal2"'), "Step-up policy must require AAL2 for protected actions.");
assert(stepUp.includes('authenticationMethod: "totp"'), "MVP step-up policy must use TOTP for high-risk actions.");
assert(!stepUp.includes("claims.iat"), "Step-up freshness must not trust JWT iat as reauthentication evidence.");
assert(/"execution\.confirm_live"[\s\S]*?maxAgeSeconds:\s*300/.test(stepUp), "Live execution confirmation must require TOTP within 5 minutes.");
for (const capability of [
  "expert.publish_research",
  "broker.connect",
  "broker.disconnect",
  "execution.confirm_live",
  "compliance.approve_expert",
  "compliance.suspend_expert",
  "performance.publish_claim"
]) {
  assert(stepUp.includes(`\"${capability}\"`), `Step-up policy missing high-risk capability ${capability}`);
}
assert(!/"execution\.create_intent"\s*:/.test(stepUp), "Creating a draft execution intent must not be confused with final live confirmation step-up.");
assert(stepUp.includes("clockSkewToleranceSeconds = 30"), "Step-up timestamp validation must retain bounded clock-skew handling.");

assert(authorization.includes("class DenyAllCapabilityResolver"), "Authorization foundation must retain a deny-all safe default.");
assert(/class DenyAllCapabilityResolver[\s\S]*?return false/.test(authorization), "Default capability resolver must deny rather than infer authorization.");
const authorizeCapabilityBody = authorization.match(/export async function authorizeCapability\([\s\S]*?\n}\n\nexport async function authorizeCurrentRequest/)?.[0] ?? "";
assert(authorizeCapabilityBody.length > 0, "authorizeCapability implementation could not be inspected.");
const allowIndex = authorizeCapabilityBody.indexOf("resolver.can");
const denyIndex = authorizeCapabilityBody.indexOf("AuthorizationDeniedError");
const stepUpIndex = authorizeCapabilityBody.indexOf("requireStepUp(");
assert(
  allowIndex >= 0 && denyIndex > allowIndex && stepUpIndex > denyIndex,
  "Resource-aware capability resolution and denial must occur before high-risk step-up prompting."
);
assert(!/user_metadata/i.test(authorization), "Authorization orchestrator must not trust editable user metadata.");

for (const operation of ["mfa.enroll", "mfa.challenge", "mfa.verify", "mfa.listFactors", "mfa.getAuthenticatorAssuranceLevel"]) {
  assert(totpClient.includes(operation), `TOTP client is missing ${operation}.`);
}
assert(/factorType:\s*"totp"/.test(totpClient), "TOTP enrollment must not drift to another factor type.");
assert(/\^\\d\{6\}\$/.test(totpClient), "TOTP client must normalize a six-digit verifier code before submission.");
for (const forbidden of ["console.", "localStorage", "sessionStorage", "service_role", "sb_secret_"]) {
  assert(!totpClient.includes(forbidden), `TOTP enrollment material must not use forbidden sink ${forbidden}.`);
}
assert(/client result is never itself authorization evidence/i.test(totpClient), "TOTP verification must retain the server-authorization boundary comment.");

console.log("Auth foundation checks passed: verified claims, default-deny capability resolution, TOTP enrollment boundary, AMR/AAL2 step-up and protected session handling are intact.");
