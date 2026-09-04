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

assert(supabaseProxy.includes("auth.getClaims()"), "Supabase proxy must verify claims during session refresh.");
assert(authContext.includes("auth.getClaims()"), "Server identity resolver must verify claims.");
assert(!supabaseProxy.includes("auth.getSession()"), "Proxy must not trust getSession() for identity.");
assert(!authContext.includes("auth.getSession()"), "Server identity resolver must not trust getSession().");
assert(/private, no-store/.test(supabaseProxy), "Auth/session responses must be private and non-cacheable.");
assert(!/SUPABASE_(SECRET|SERVICE_ROLE)/.test(supabaseProxy + authContext), "Auth foundation must not depend on privileged Supabase keys.");
for (const prefix of ["/app/", "/account/", "/settings/", "/broker/", "/paper/", "/execution/", "/expert/", "/admin/"]) {
  assert(rootProxy.includes(prefix), `Proxy matcher is missing protected surface ${prefix}`);
}
for (const capability of ["broker.connect", "execution.confirm_live", "compliance.approve_expert"]) {
  assert(capabilities.includes(`\"${capability}\"`), `Capability contract missing ${capability}`);
}

console.log("Auth foundation checks passed: verified claims, private cache policy, protected matchers and capability boundaries are intact.");
