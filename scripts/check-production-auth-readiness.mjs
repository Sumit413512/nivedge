import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  validateProductionAuthReadinessState,
} from "./production-auth-readiness-policy.mjs";
import {
  validateProtectedAuthAcceptanceEvidence,
} from "./protected-auth-evidence-policy.mjs";
import {
  validateProductionPersistenceEvidence,
} from "./production-persistence-evidence-policy.mjs";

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
const productionPersistenceEvidence = JSON.parse(
  read("config/production-persistence-acceptance-evidence.json")
);
const productionPersistencePromotion = JSON.parse(
  read("supabase/production-persistence-promotion.json")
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

const persistenceEvidenceErrors = validateProductionPersistenceEvidence({
  evidence: productionPersistenceEvidence,
  readiness,
  promotion: productionPersistencePromotion,
});
if (persistenceEvidenceErrors.length > 0) {
  fail(persistenceEvidenceErrors.join("\n"));
}

for (const required of [
  "NIVEDGE_CUSTOMER_AUTH_ENABLED=false",
  "NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED=false",
  "NIVEDGE_AUTH_ACCEPTANCE_EMAILS=",
]) {
  if (!envExample.includes(required)) {
    fail(`Source environment example is missing fail-closed Auth control: ${required}`);
  }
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

for (const required of [
  "isProductionTurnstileConfigured()",
  'process.env.NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED === "true"',
  'process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED !== "true"',
  'normalizedHost === "nivedge.net"',
  "parseCustomerAuthAcceptanceEmails(process.env.NIVEDGE_AUTH_ACCEPTANCE_EMAILS).length > 0",
  "matchesDesignatedProductionAuthProjectForAcceptance(",
]) {
  if (!customerAuthServer.includes(required)) {
    fail(`Production customer Auth server gate is missing: ${required}`);
  }
}
if (!turnstileServer.includes("NIVEDGE_TURNSTILE_SECRET_KEY")) {
  fail("Production customer Auth must remain fail-closed without the server-only Turnstile secret.");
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
    ? "Production Auth readiness passed: accepted_bound has every required provider and ordinary-vs-owner control verified."
    : readiness.production_supabase_state === "acceptance_bound"
      ? "Production Auth readiness passed: protected acceptance may use browser-safe Production Supabase config while normal public Auth remains disabled."
      : readiness.production_supabase_designated
        ? "Production Auth readiness passed: Production is designated_unbound and absent from the live runtime."
        : "Production Auth readiness passed: issue #16 remains fail-closed with no production Supabase designation or live runtime binding."
);
