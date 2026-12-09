import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  validateProductionAuthReadinessState,
} from "./production-auth-readiness-policy.mjs";
import {
  validateProtectedAuthAcceptanceEvidence,
} from "./protected-auth-evidence-policy.mjs";

function read(path) {
  return readFileSync(path, "utf8");
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function collectFiles(root) {
  const files = [];
  for (const name of readdirSync(root)) {
    const path = join(root, name);
    const stat = statSync(path);
    if (stat.isDirectory()) files.push(...collectFiles(path));
    else if (/\.(?:ts|tsx|js|mjs)$/.test(name)) files.push(path);
  }
  return files;
}

const readiness = JSON.parse(read("config/production-auth-readiness.json"));
const publication = JSON.parse(read("config/publication-readiness.json"));
const isolation = JSON.parse(read("config/project-isolation.json"));
const protectedAuthEvidence = JSON.parse(
  read("config/protected-auth-acceptance-evidence.json")
);
const envExample = read(".env.example");
const customerAuth = read("src/modules/identity/customer-auth.ts");
const customerAuthServer = read("src/modules/identity/customer-auth-server.ts");
const turnstileServer = read("src/modules/identity/turnstile-server.ts");
const envConfig = read("src/lib/config/env.ts");

const stateErrors = validateProductionAuthReadinessState({
  readiness,
  publication,
  isolation,
});
if (stateErrors.length > 0) {
  fail(stateErrors.join("\n"));
}

const evidenceErrors = validateProtectedAuthAcceptanceEvidence({
  evidence: protectedAuthEvidence,
  readiness,
  isolation,
});
if (evidenceErrors.length > 0) {
  fail(evidenceErrors.join("\n"));
}

if (!envExample.includes("NIVEDGE_CUSTOMER_AUTH_ENABLED=false")) {
  fail("Source environment example must keep customer Auth disabled by default.");
}
if (!envExample.includes("NIVEDGE_TURNSTILE_SITE_KEY=") ||
    !envExample.includes("NIVEDGE_TURNSTILE_SECRET_KEY=") ||
    envExample.includes("NEXT_PUBLIC_TURNSTILE_SECRET") ||
    envExample.includes("NEXT_PUBLIC_NIVEDGE_TURNSTILE_SECRET")) {
  fail("Environment example must document the server-only Turnstile secret without any browser-exposed secret alias.");
}

for (const required of [
  'config.appEnv !== "nivedge-production"',
  `providerHost === "${isolation.development_supabase_project_ref}.supabase.co"`,
  "sb_publishable_",
]) {
  if (!customerAuth.includes(required)) {
    fail(`Customer Auth production gate is missing: ${required}`);
  }
}

if (!customerAuthServer.includes("isProductionTurnstileConfigured()") ||
    !turnstileServer.includes("NIVEDGE_TURNSTILE_SECRET_KEY")) {
  fail("Production customer Auth must remain fail-closed without server-side Turnstile verification.");
}

for (const forbiddenRef of isolation.forbidden_supabase_project_refs ?? []) {
  if (!envConfig.includes(forbiddenRef)) {
    fail(`Runtime environment validation must continue to block externally forbidden Supabase project ${forbiddenRef}.`);
  }
}

const applicationSource = collectFiles("src").map((path) => [path, read(path)]);
for (const [path, source] of applicationSource) {
  for (const forbidden of ["SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE", "SUPABASE_SERVICE_ROLE_KEY", "sb_secret_"]) {
    if (source.includes(forbidden)) {
      fail(`${path} must not depend on privileged Supabase credential material: ${forbidden}`);
    }
  }
}

console.log(
  readiness.production_auth_approved
    ? "Production Auth readiness passed: a distinct production environment is accepted, bound and every required control is verified."
    : readiness.production_supabase_designated
      ? "Production Auth readiness passed: a distinct production environment is designated but remains unbound while acceptance controls are incomplete."
      : "Production Auth readiness passed: issue #16 remains fail-closed with no production Supabase designation or live runtime binding."
);
