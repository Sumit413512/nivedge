import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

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
const envExample = read(".env.example");
const customerAuth = read("src/modules/identity/customer-auth.ts");
const customerAuthServer = read("src/modules/identity/customer-auth-server.ts");
const turnstileServer = read("src/modules/identity/turnstile-server.ts");
const envConfig = read("src/lib/config/env.ts");

if (readiness.schema !== "nivedge-production-auth-readiness/v1") {
  fail("Production Auth readiness schema changed unexpectedly.");
}
if (readiness.issue !== "#16") {
  fail("Production Auth readiness must remain bound to issue #16.");
}

const booleanFields = [
  "production_auth_approved",
  "production_supabase_designated",
  "schema_migrations_verified",
  "rls_and_grants_verified",
  "security_advisors_verified",
  "performance_advisors_verified",
  "health_checks_verified",
  "backup_restore_verified",
  "turnstile_production_verified",
  "email_otp_delivery_verified",
  "domain_browser_acceptance_verified",
  "secret_custody_verified",
  "incident_rollback_verified",
];

for (const field of booleanFields) {
  if (typeof readiness[field] !== "boolean") {
    fail(`Production Auth readiness must define boolean ${field}.`);
  }
}

const observed = readiness.observed_vercel_production_state;
for (const field of [
  "customer_auth_enabled",
  "supabase_url_configured",
  "supabase_publishable_key_configured",
  "privileged_supabase_key_configured",
]) {
  if (typeof observed?.[field] !== "boolean") {
    fail(`Observed Vercel production state must define boolean ${field}.`);
  }
}

if (!Array.isArray(readiness.forbidden_project_refs) ||
    !readiness.forbidden_project_refs.includes("pnnnujpxugsuiqmcatcz") ||
    !readiness.forbidden_project_refs.includes("cnpsvfpcxbrygynihlxs")) {
  fail("Production Auth readiness must forbid both NIVEDGE Development and the PlaceAI Supabase project.");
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
  'providerHost === "pnnnujpxugsuiqmcatcz.supabase.co"',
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

if (!envConfig.includes("cnpsvfpcxbrygynihlxs")) {
  fail("Runtime environment validation must continue to block the PlaceAI Supabase project.");
}

const applicationSource = collectFiles("src").map((path) => [path, read(path)]);
for (const [path, source] of applicationSource) {
  for (const forbidden of ["SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE", "SUPABASE_SERVICE_ROLE_KEY", "sb_secret_"]) {
    if (source.includes(forbidden)) {
      fail(`${path} must not depend on privileged Supabase credential material: ${forbidden}`);
    }
  }
}

const approved = readiness.production_auth_approved;
if (!approved) {
  if (publication.production_auth_persistence_approved !== false) {
    fail("Publication readiness cannot approve production Auth/persistence while the Auth gate is open.");
  }
  if (readiness.production_supabase_designated ||
      readiness.production_supabase_project_ref !== null ||
      readiness.production_supabase_region !== null) {
    fail("Unapproved production Auth must not claim a designated production Supabase project.");
  }
  if (observed.customer_auth_enabled ||
      observed.supabase_url_configured ||
      observed.supabase_publishable_key_configured ||
      observed.privileged_supabase_key_configured) {
    fail("Observed Vercel production Auth dependencies must remain absent/disabled while production Auth is unapproved.");
  }
} else {
  const prerequisites = [
    "production_supabase_designated",
    "schema_migrations_verified",
    "rls_and_grants_verified",
    "security_advisors_verified",
    "performance_advisors_verified",
    "health_checks_verified",
    "backup_restore_verified",
    "turnstile_production_verified",
    "email_otp_delivery_verified",
    "domain_browser_acceptance_verified",
    "secret_custody_verified",
    "incident_rollback_verified",
  ];
  for (const field of prerequisites) {
    if (readiness[field] !== true) {
      fail(`Production Auth approval requires ${field}=true.`);
    }
  }

  const ref = readiness.production_supabase_project_ref;
  if (typeof ref !== "string" || !/^[a-z0-9]{20}$/.test(ref) ||
      readiness.forbidden_project_refs.includes(ref)) {
    fail("Approved production Auth requires a new valid Supabase project ref distinct from development and PlaceAI.");
  }
  if (typeof readiness.production_supabase_region !== "string" ||
      readiness.production_supabase_region.length < 3) {
    fail("Approved production Auth requires an explicit production Supabase region.");
  }
  if (publication.production_auth_persistence_approved !== true) {
    fail("Publication readiness must agree when production Auth/persistence is approved.");
  }
  if (!observed.customer_auth_enabled ||
      !observed.supabase_url_configured ||
      !observed.supabase_publishable_key_configured ||
      observed.privileged_supabase_key_configured) {
    fail("Approved production Auth requires public Supabase config + customer Auth enabled and still forbids a privileged Supabase key.");
  }
}

console.log(
  approved
    ? "Production Auth readiness passed: every required production acceptance control is explicitly verified."
    : "Production Auth readiness passed: issue #16 remains fail-closed with no production Supabase binding or privileged-key dependency."
);
