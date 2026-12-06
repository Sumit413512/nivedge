import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function read(path) {
  return readFileSync(path, "utf8");
}

function fail(message) {
  console.error(`NIVEDGE project-isolation boundary FAILED: ${message}`);
  process.exit(1);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

function collectCodeFiles(root) {
  const files = [];
  if (!existsSync(root)) return files;
  for (const name of readdirSync(root)) {
    const path = join(root, name);
    const stat = statSync(path);
    if (stat.isDirectory()) files.push(...collectCodeFiles(path));
    else if (/\.(?:ts|tsx|js|mjs|cjs)$/.test(name)) files.push(path);
  }
  return files;
}

const manifest = JSON.parse(read("config/project-isolation.json"));
const development = JSON.parse(read("config/development-supabase.json"));
const productionAuth = JSON.parse(read("config/production-auth-readiness.json"));
const vercel = JSON.parse(read("config/vercel-prelaunch-control.json"));
const packageJson = JSON.parse(read("package.json"));
const envExample = read(".env.example");
const envRuntime = read("src/lib/config/env.ts");

assert(manifest.schema === "nivedge-project-isolation/v1", "unexpected isolation manifest schema.");
assert(manifest.product === "NIVEDGE", "product identity must be exactly NIVEDGE.");
assert(manifest.repository === "Sumit413512/nivedge", "repository identity must remain Sumit413512/nivedge.");
assert(manifest.canonical_domain === "nivedge.net", "canonical domain must remain nivedge.net.");
assert(packageJson.name === "nivedge", "package identity must remain nivedge.");

for (const [key, value] of Object.entries(manifest.policy ?? {})) {
  assert(typeof value === "boolean", `policy ${key} must be boolean.`);
}
assert(manifest.policy.allow_cross_project_database_reuse === false, "cross-project database reuse must remain forbidden.");
assert(manifest.policy.allow_cross_project_secret_reuse === false, "cross-project secret reuse must remain forbidden.");
assert(manifest.policy.allow_cross_project_domain_reuse === false, "cross-project domain reuse must remain forbidden.");
assert(manifest.policy.allow_cross_project_deployment_reuse === false, "cross-project deployment reuse must remain forbidden.");
assert(manifest.policy.production_requires_distinct_supabase_project === true, "production must require a distinct Supabase project.");

assert(
  vercel.project_id === manifest.vercel_project_id,
  "Vercel project ID drifted away from the NIVEDGE project."
);
assert(
  vercel.canonical_domain === manifest.canonical_domain &&
  vercel.www_redirect === manifest.canonical_domain,
  "Vercel canonical/redirect domains must remain NIVEDGE-only."
);

assert(
  development.projectRef === manifest.development_supabase_project_ref,
  "development Supabase ref must match the dedicated NIVEDGE Development project."
);
assert(
  development.url === `https://${manifest.development_supabase_project_ref}.supabase.co`,
  "development Supabase URL must resolve only to the dedicated NIVEDGE Development project."
);

const forbiddenRefs = manifest.forbidden_supabase_project_refs;
assert(
  Array.isArray(forbiddenRefs) && forbiddenRefs.length > 0,
  "at least one explicitly forbidden external Supabase ref must remain recorded."
);
assert(
  new Set(forbiddenRefs).size === forbiddenRefs.length,
  "forbidden Supabase project refs must be unique."
);
assert(
  !forbiddenRefs.includes(manifest.development_supabase_project_ref),
  "dedicated NIVEDGE Development cannot be classified as an external forbidden project."
);

for (const ref of forbiddenRefs) {
  assert(/^[a-z0-9]{20}$/.test(ref), `forbidden Supabase ref has invalid shape: ${ref}`);
  assert(
    productionAuth.forbidden_project_refs.includes(ref),
    `production Auth gate must continue to forbid external Supabase ref ${ref}.`
  );
  assert(
    envRuntime.includes(`"${ref}"`),
    `runtime environment validation must explicitly block external Supabase ref ${ref}.`
  );
}
assert(
  productionAuth.forbidden_project_refs.includes(manifest.development_supabase_project_ref),
  "production Auth must continue to forbid promotion of the NIVEDGE Development database as production."
);

if (productionAuth.production_supabase_project_ref !== null) {
  const productionRef = productionAuth.production_supabase_project_ref;
  assert(
    productionRef !== manifest.development_supabase_project_ref && !forbiddenRefs.includes(productionRef),
    "production Supabase must be distinct from NIVEDGE Development and every external project."
  );
}

const runtimeAllowlist = new Set(
  manifest.runtime_source_allowlist_for_external_project_markers ?? []
);
const foreignTechnicalMarker = /(?:https?:\\/\\/[^"'\\s`]*placeai|placeai\\.(?:in|com|net)|placeai[-_]rxpp)/i;
for (const path of collectCodeFiles("src")) {
  const normalizedPath = path.replaceAll("\\", "/");
  const source = read(path);
  const hasExternalTechnicalMarker = foreignTechnicalMarker.test(source);
  const hasExternalRef = forbiddenRefs.some((ref) => source.includes(ref));
  if ((hasExternalTechnicalMarker || hasExternalRef) && !runtimeAllowlist.has(normalizedPath)) {
    fail(`${path} contains an external-project technical identifier outside the explicit isolation guard.`);
  }
}

for (const path of [
  ".env.example",
  "next.config.ts",
  "open-next.config.ts",
  "wrangler.jsonc",
  ".github/workflows/ci.yml"
]) {
  if (!existsSync(path)) continue;
  const source = read(path);
  assert(
    !foreignTechnicalMarker.test(source) && !forbiddenRefs.some((ref) => source.includes(ref)),
    `${path} must not contain another product's technical configuration.`
  );
}

assert(
  envExample.includes("NEXT_PUBLIC_SUPABASE_URL=") &&
  envExample.includes("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=") &&
  !/NEXT_PUBLIC_SUPABASE_URL=https?:\/\//.test(envExample),
  "source environment template must not pin a concrete hosted Supabase project."
);
assert(
  envExample.includes("NIVEDGE_CUSTOMER_AUTH_ENABLED=false"),
  "customer Auth must remain fail-closed by default."
);

console.log(
  "NIVEDGE project-isolation boundary passed: repository, Vercel, domain and Supabase identities remain NIVEDGE-only; external project reuse is blocked."
);
