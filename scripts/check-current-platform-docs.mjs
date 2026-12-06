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

const docs = {
  charter: read("docs/01-product/08_PROJECT_CHARTER_V0_1.md"),
  architecture: read("docs/04-architecture/01_SYSTEM_ARCHITECTURE_V0_1.md"),
  environment: read("docs/04-architecture/08_ENVIRONMENT_STRATEGY_V0_1.md"),
  security: read("docs/05-security/00_SECURITY_PLAN.md"),
  backup: read("docs/07-operations/01_BACKUP_RECOVERY_PLAN_V0_1.md"),
  rollback: read("docs/07-operations/03_ROLLBACK_PLAN_V0_1.md"),
  release: read("docs/07-operations/04_RELEASE_CHECKLIST_V0_1.md"),
  productionAcceptance: read("docs/07-operations/05_PRODUCTION_ACCEPTANCE_CHECKLIST_V0_1.md"),
  deployment: read("docs/10-deployment/01_DEPLOYMENT_PLAN_BASELINE.md"),
  dns: read("docs/10-deployment/13_DNS_VERCEL_PLAN.md"),
  cicd: read("docs/10-deployment/14_CI_CD_PLAN_V0_1.md"),
  supersededVercelAdr: read("docs/04-architecture/adrs/ADR-006_VERCEL_ONLY_DEPLOYMENT.md"),
  cloudflareBoundaryAdr: read("docs/04-architecture/adrs/ADR-007_CLOUDFLARE_DEVELOPMENT_PRODUCTION_UNDESIGNATED.md"),
  currentHostingAdr: read("docs/04-architecture/adrs/ADR-008_PROTECTED_VERCEL_PRELAUNCH_DOMAIN.md"),
  publicationReadiness: read("config/publication-readiness.json"),
  vercelConfig: read("vercel.json"),
  vercelPrelaunch: read("config/vercel-prelaunch-control.json"),
  riskRegister: read("docs/00-project/03_RISK_REGISTER.md")
};

for (const [name, text] of Object.entries(docs)) {
  assert(
    !text.includes("Cloudflare is explicitly out of scope"),
    `${name}: living platform documentation must not exclude the verified Cloudflare development path.`
  );
  assert(
    !text.includes("Cloudflare is explicitly excluded from the active architecture"),
    `${name}: living platform documentation must not claim Cloudflare is excluded.`
  );
  assert(
    !text.includes("Canonical platform: Vercel"),
    `${name}: Vercel must not be presented as the canonical development platform.`
  );
  assert(
    !text.includes("Vercel Git integration builds/deploys source revisions"),
    `${name}: CI/CD documentation must not retain the superseded Vercel deployment assumption.`
  );
  assert(
    !text.includes("A dedicated Nivedge Supabase project is required before Auth or M001 persistence work proceeds"),
    `${name}: the dedicated NIVEDGE Development project already exists and must not be described as missing.`
  );
  assert(
    !text.includes("GitHub private repository is canonical source history"),
    `${name}: repository visibility must not be misstated as private.`
  );
}

assert(
  docs.charter.includes("Cloudflare Workers: verified PR-preview and stable development hosting path") &&
    docs.charter.includes("Vercel: protected pre-launch host for the acquired `nivedge.net` custom domain and current production-hosting candidate"),
  "Project charter must distinguish Cloudflare development from the protected Vercel production candidate."
);

assert(
  docs.architecture.includes("Cloudflare Worker/OpenNext + Next.js App Router") &&
    docs.architecture.includes("Vercel is now the protected pre-launch host for the acquired `nivedge.net` domain") &&
    docs.architecture.includes("It is **not** production-accepted"),
  "System architecture must distinguish Cloudflare development from the protected-but-unaccepted Vercel candidate."
);

assert(
  docs.environment.includes("pnnnujpxugsuiqmcatcz") &&
    docs.environment.includes("Vercel currently hosts the acquired and verified `nivedge.net` custom domain") &&
    docs.environment.includes("Production is **not yet accepted**") &&
    docs.environment.includes("Cloudflare Worker Preview"),
  "Environment strategy must retain NIVEDGE Development, Cloudflare preview and the protected Vercel candidate without claiming production acceptance."
);

assert(
  docs.security.includes("pnnnujpxugsuiqmcatcz") &&
    docs.security.includes("Cloudflare Workers is the verified current development and PR-preview hosting path") &&
    docs.security.includes("GitHub `main` protection/ruleset"),
  "Security plan must retain the verified development environment and unresolved production/supply-chain gates."
);

assert(
  docs.deployment.includes("Cloudflare Workers is the verified NIVEDGE **development and PR-preview** hosting path") &&
    docs.deployment.includes("Vercel is now the protected pre-launch host for the acquired `nivedge.net` custom domain") &&
    docs.deployment.includes("It is **not production-accepted**"),
  "Deployment baseline must keep Cloudflare development and protected Vercel production candidacy distinct from production acceptance."
);

assert(
  docs.dns.includes("Historical filename retained for documentation-matrix compatibility") &&
    docs.dns.includes("`nivedge.net` is externally registered") &&
    docs.dns.includes("deployment protection is scoped to **all**") &&
    docs.dns.includes("Automatic Vercel custom-domain assignment is disabled"),
  "DNS/Vercel plan must retain acquired-domain identity and pre-launch protection/promotion controls."
);

assert(
  docs.supersededVercelAdr.includes("Status: SUPERSEDED") &&
    docs.supersededVercelAdr.includes("See ADR-007"),
  "Historical ADR-006 must remain explicitly superseded."
);

assert(
  docs.cloudflareBoundaryAdr.includes("PRODUCTION-HOSTING PORTION SUPERSEDED BY ADR-008") &&
    docs.cloudflareBoundaryAdr.includes("Cloudflare Workers is the canonical **development and PR-preview** hosting path"),
  "ADR-007 must retain the Cloudflare development boundary while deferring the newer production-candidate decision to ADR-008."
);

assert(
  docs.currentHostingAdr.includes("Status: ACCEPTED") &&
    docs.currentHostingAdr.includes("Cloudflare remains the canonical development and PR-preview hosting path") &&
    docs.currentHostingAdr.includes("Vercel is selected as the protected pre-launch custom-domain host and current production-hosting candidate") &&
    docs.currentHostingAdr.includes("not as production-accepted infrastructure"),
  "Current hosting ADR must preserve Cloudflare development and protected Vercel candidacy without claiming production acceptance."
);

assert(
  docs.riskRegister.includes("Vercel/Cloudflare roles drift or duplicate one another") &&
    docs.riskRegister.includes("Automatic Vercel Git deployment silently moves the custom domain") &&
    docs.riskRegister.includes("Hosted Supabase broker Edge Function differs from reviewed repository source") &&
    docs.riskRegister.includes("NIVEDGE Development database cannot be independently inspected"),
  "Risk register must retain the current dual-hosting, custom-domain, hosted-source parity and database-inspection risks."
);

assert(
  docs.publicationReadiness.includes('"custom_domain": "nivedge.net"') &&
    docs.publicationReadiness.includes('"custom_domain_acquired": true') &&
    docs.publicationReadiness.includes('"custom_domain_access_protected": true') &&
    docs.publicationReadiness.includes('"production_hosting_candidate": "vercel"') &&
    docs.publicationReadiness.includes('"production_hosting_approved": false'),
  "Publication readiness must distinguish acquired/protected domain state from production approval."
);

assert(
  docs.vercelConfig.includes('"deploymentEnabled": false') &&
    docs.vercelConfig.includes('"enabled": false'),
  "Vercel source configuration must retain both current and compatibility Git deployment guards."
);

assert(
  docs.cicd.includes("Cloudflare Preview") &&
    docs.cicd.includes("Cloudflare Development") &&
    docs.cicd.includes("Vercel is the current protected production-hosting candidate") &&
    docs.cicd.includes("automatic custom-domain assignment disabled"),
  "CI/CD plan must reflect the verified Cloudflare development flow without inventing production promotion."
);

assert(
  docs.productionAcceptance.includes("Vercel production-hosting candidate explicitly approved as the production target") &&
    docs.productionAcceptance.includes("Development CI performance-smoke numbers are not used as production capacity/SLA evidence"),
  "Production acceptance must require explicit Vercel target acceptance and real production performance evidence."
);

assert(
  docs.vercelPrelaunch.includes('"sso_protection_scope": "all"') &&
    docs.vercelPrelaunch.includes('"preview_deployments_disabled": true') &&
    docs.vercelPrelaunch.includes('"auto_assign_custom_domains": false') &&
    docs.vercelPrelaunch.includes('"production_accepted": false'),
  "Vercel pre-launch control record must retain protected remote expectations until production acceptance."
);

console.log(
  "Current platform documentation control passed: Cloudflare development, protected Vercel domain candidacy, dedicated NIVEDGE Development and unaccepted production gates are consistent."
);
