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
  currentHostingAdr: read("docs/04-architecture/adrs/ADR-007_CLOUDFLARE_DEVELOPMENT_PRODUCTION_UNDESIGNATED.md"),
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
    `${name}: Vercel must not be presented as the current canonical hosting platform.`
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
    docs.charter.includes("Vercel: historical/optional"),
  "Project charter must describe the current development hosting path and Vercel's optional historical status."
);

assert(
  docs.architecture.includes("Cloudflare Worker/OpenNext + Next.js App Router") &&
    docs.architecture.includes("Production hosting/persistence/provider topology is not yet designated"),
  "System architecture must distinguish current Cloudflare development topology from undesignated production."
);

assert(
  docs.environment.includes("pnnnujpxugsuiqmcatcz") &&
    docs.environment.includes("Production is **not yet designated**") &&
    docs.environment.includes("Cloudflare Worker Preview"),
  "Environment strategy must retain the dedicated NIVEDGE Development identity, Cloudflare preview path and unselected production boundary."
);

assert(
  docs.security.includes("pnnnujpxugsuiqmcatcz") &&
    docs.security.includes("Cloudflare Workers is the verified current development and PR-preview hosting path") &&
    docs.security.includes("GitHub `main` protection/ruleset"),
  "Security plan must retain the verified development environment and unresolved production/supply-chain gates."
);

assert(
  docs.deployment.includes("Cloudflare Workers is the verified NIVEDGE **development and PR-preview** hosting path") &&
    docs.deployment.includes("Production hosting is not yet explicitly designated"),
  "Deployment baseline must keep development hosting and production acceptance distinct."
);

assert(
  docs.dns.includes("Historical filename retained for documentation-matrix compatibility") &&
    docs.dns.includes("Production hosting has not been explicitly selected or accepted") &&
    docs.dns.includes("Domain acquisition is not currently verified"),
  "Legacy DNS/Vercel filename must state its non-canonical status and must not falsely claim that the custom domain has been acquired."
);

assert(
  docs.supersededVercelAdr.includes("Status: SUPERSEDED") &&
    docs.supersededVercelAdr.includes("See ADR-007"),
  "Historical ADR-006 must remain explicitly superseded by the current hosting decision."
);

assert(
  docs.currentHostingAdr.includes("Status: ACCEPTED") &&
    docs.currentHostingAdr.includes("Cloudflare Workers is the canonical **development and PR-preview** hosting path") &&
    docs.currentHostingAdr.includes("No provider is designated as NIVEDGE production hosting"),
  "Current hosting ADR must preserve Cloudflare development/preview and an undesignated production target."
);

assert(
  docs.riskRegister.includes("Historical Vercel/Cloudflare decisions cause duplicate or contradictory deployment architecture") &&
    docs.riskRegister.includes("Hosted Supabase broker Edge Function differs from reviewed repository source") &&
    docs.riskRegister.includes("NIVEDGE Development database cannot be independently inspected"),
  "Risk register must retain the current pre-launch deployment, hosted-source parity and database-inspection risks."
);

assert(
  docs.cicd.includes("Cloudflare Preview") &&
    docs.cicd.includes("Cloudflare Development") &&
    docs.cicd.includes("Production promotion is not defined until a production hosting/environment target is explicitly approved"),
  "CI/CD plan must reflect the verified Cloudflare development flow without inventing production promotion."
);

assert(
  docs.productionAcceptance.includes("Production hosting target explicitly approved") &&
    docs.productionAcceptance.includes("Development CI performance-smoke numbers are not used as production capacity/SLA evidence"),
  "Production acceptance must require explicit environment selection and real production performance evidence."
);

console.log(
  "Current platform documentation control passed: charter, architecture, environment, security, recovery, release and deployment plans share the verified Cloudflare-development/dedicated-Supabase/unselected-production boundary."
);
