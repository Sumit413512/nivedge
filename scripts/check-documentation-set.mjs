import { existsSync, readFileSync } from "node:fs";

const requiredFiles = [
  "docs/01-product/08_PROJECT_CHARTER_V0_1.md",
  "docs/01-product/01_PRODUCT_VISION.md",
  "docs/01-product/02_PRD_V0_1.md",
  "docs/01-product/03_PERSONAS_JTBD.md",
  "docs/01-product/09_USER_JOURNEY_MAP_V0_1.md",
  "docs/01-product/10_FEATURE_INVENTORY_V0_1.md",
  "docs/01-product/11_MVP_POST_MVP_SCOPE_V0_1.md",
  "docs/02-design/01_INFORMATION_ARCHITECTURE_V0_1.md",
  "docs/02-design/03_NAVIGATION_PAGE_SCREEN_INVENTORY_V0_1.md",
  "docs/03-requirements/01_PRODUCT_REQUIREMENTS_V0_1.md",
  "docs/03-requirements/03_NON_FUNCTIONAL_REQUIREMENTS_V0_1.md",
  "docs/03-requirements/02_USER_STORIES_ACCEPTANCE_V0_1.md",
  "docs/03-requirements/04_DATA_CLASSIFICATION_V0_1.md",
  "docs/05-security/00_SECURITY_PLAN.md",
  "docs/05-security/04_PRIVACY_DATA_RETENTION_V0_1.md",
  "docs/03-requirements/05_ACCESSIBILITY_REQUIREMENTS_V0_1.md",
  "docs/03-requirements/06_PERFORMANCE_REQUIREMENTS_V0_1.md",
  "docs/03-requirements/07_SEO_REQUIREMENTS_V0_1.md",
  "docs/03-requirements/08_PRODUCT_ANALYTICS_REQUIREMENTS_V0_1.md",
  "docs/03-requirements/09_ERROR_LOGGING_REQUIREMENTS_V0_1.md",
  "docs/03-requirements/10_BROWSER_DEVICE_SUPPORT_V0_1.md",
  "docs/04-architecture/08_ENVIRONMENT_STRATEGY_V0_1.md",
  "docs/04-architecture/01_SYSTEM_ARCHITECTURE_V0_1.md",
  "docs/04-architecture/03_DATA_MODEL_V0_1.md",
  "docs/04-architecture/05_SUPABASE_SCHEMA_RLS_PLAN_V0_1.md",
  "docs/04-architecture/04_AUTH_AUTHZ_V0_1.md",
  "docs/04-architecture/06_API_CONTRACTS_V0_1.md",
  "docs/06-email/00_EMAIL_INFRASTRUCTURE_PLAN.md",
  "docs/10-deployment/01_DEPLOYMENT_PLAN_BASELINE.md",
  "docs/10-deployment/13_DNS_VERCEL_PLAN.md",
  "docs/10-deployment/14_CI_CD_PLAN_V0_1.md",
  "docs/09-testing/07_PRODUCT_TEST_STRATEGY_V0_1.md",
  "docs/07-operations/01_BACKUP_RECOVERY_PLAN_V0_1.md",
  "docs/07-operations/02_INCIDENT_RESPONSE_PLAN_V0_1.md",
  "docs/07-operations/03_ROLLBACK_PLAN_V0_1.md",
  "docs/07-operations/04_RELEASE_CHECKLIST_V0_1.md",
  "docs/07-operations/05_PRODUCTION_ACCEPTANCE_CHECKLIST_V0_1.md",
  "docs/07-operations/06_OPERATIONS_RUNBOOK_V0_1.md",
  "docs/07-operations/07_DEVELOPER_SETUP_GUIDE_V0_1.md",
  "docs/07-operations/08_ENVIRONMENT_VARIABLE_REFERENCE_V0_1.md",
  "docs/07-operations/09_DEPENDENCY_INVENTORY_V0_1.md",
  "docs/07-operations/10_THIRD_PARTY_SERVICE_INVENTORY_V0_1.md",
  "docs/05-security/05_COOKIE_TRACKING_INVENTORY_V0_1.md",
  "docs/05-security/06_LEGAL_PAGE_REQUIREMENTS_V0_1.md",
  "docs/07-operations/11_FINAL_HANDOVER_SKELETON.md"
];

const missing = requiredFiles.filter((path) => !existsSync(path));
if (missing.length) {
  console.error(`Master documentation set is missing ${missing.length} required source file(s):\n${missing.join("\n")}`);
  process.exit(1);
}

const matrix = readFileSync("docs/00-project/10_DOCUMENTATION_COMPLETENESS_MATRIX.md", "utf8");
const numberedRows = [...matrix.matchAll(/^\|\s*(\d+)\s*\|/gm)].map((match) => Number(match[1]));
const uniqueRows = new Set(numberedRows);
if (uniqueRows.size !== 50 || !uniqueRows.has(1) || !uniqueRows.has(50)) {
  console.error(`Documentation completeness matrix must retain exactly 50 numbered master items; found ${uniqueRows.size}.`);
  process.exit(1);
}

console.log(`Documentation control passed: ${requiredFiles.length} source files present and all 50 master items remain mapped.`);
