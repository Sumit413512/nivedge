import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PROTECTED_AUTH_EVIDENCE_FIELDS,
  validateProtectedAuthAcceptanceEvidence,
} from "./protected-auth-evidence-policy.mjs";

const evidence = JSON.parse(
  readFileSync("config/protected-auth-acceptance-evidence.json", "utf8")
);
const readiness = JSON.parse(
  readFileSync("config/production-auth-readiness.json", "utf8")
);
const isolation = JSON.parse(
  readFileSync("config/project-isolation.json", "utf8")
);

function clone(value) {
  return structuredClone(value);
}

function validate(nextEvidence, nextReadiness = readiness) {
  return validateProtectedAuthAcceptanceEvidence({
    evidence: nextEvidence,
    readiness: nextReadiness,
    isolation,
  });
}

assert.deepEqual(
  validate(evidence),
  [],
  "Current uncollected protected Auth evidence record must be valid."
);

const collected = clone(evidence);
collected.status = "collected_unreviewed";
collected.git_sha = "a".repeat(40);
collected.protected_deployment_id = "dpl_ProtectedAcceptance123";
collected.started_at_utc = "2026-12-09T18:00:00.000Z";
collected.completed_at_utc = "2026-12-09T18:15:00.000Z";
collected.public_auth_enabled_during_run = false;
collected.public_registration_enabled_during_run = false;
collected.acceptance_mode_enabled_during_run = true;
collected.checks.protected_registration_closed_verified = {
  passed: true,
  evidence_ref: "issue-16:protected-registration-closed",
};
assert.deepEqual(
  validate(collected),
  [],
  "Sanitized protected acceptance evidence may be collected before readiness review."
);

const leaked = clone(collected);
leaked.checks.protected_registration_closed_verified.evidence_ref =
  "access_token=secret";
assert(
  validate(leaked).some((error) => error.includes("sensitive material")),
  "Evidence references must reject token-like secret material."
);

const publicAuth = clone(collected);
publicAuth.public_auth_enabled_during_run = true;
assert(
  validate(publicAuth).some((error) => error.includes("public customer Auth disabled")),
  "Protected acceptance evidence is invalid if public Auth was enabled during the run."
);

const publicRegistration = clone(collected);
publicRegistration.public_registration_enabled_during_run = true;
assert(
  validate(publicRegistration).some((error) => error.includes("public registration disabled")),
  "Protected acceptance evidence is invalid if public registration was enabled."
);

const wrongProject = clone(collected);
wrongProject.production_supabase_project_ref = isolation.development_supabase_project_ref;
assert(
  validate(wrongProject).some((error) => error.includes("designated NIVEDGE Production")),
  "Protected Auth evidence must never point at NIVEDGE Development."
);

const reviewed = clone(collected);
reviewed.status = "reviewed";
for (const field of PROTECTED_AUTH_EVIDENCE_FIELDS) {
  reviewed.checks[field] = {
    passed: true,
    evidence_ref: `issue-16:${field}`,
  };
}
const promoted = clone(readiness);
for (const field of PROTECTED_AUTH_EVIDENCE_FIELDS) promoted[field] = true;
assert.deepEqual(
  validate(reviewed, promoted),
  [],
  "Reviewed sanitized evidence may support the corresponding role-separation readiness fields."
);

const unreviewedPromotion = clone(promoted);
assert(
  validate(collected, unreviewedPromotion).some((error) =>
    error.includes("requires reviewed protected Auth evidence")
  ),
  "Readiness booleans cannot be promoted from unreviewed evidence."
);

const missingProof = clone(reviewed);
missingProof.checks.owner_admin_allowlist_verified = {
  passed: false,
  evidence_ref: null,
};
assert(
  validate(missingProof, promoted).some((error) =>
    error.includes("owner_admin_allowlist_verified=true requires matching passing")
  ),
  "Owner-admin readiness cannot be promoted without matching passing evidence."
);

console.log(
  "Protected Auth evidence provenance tests passed: project/host/deployment metadata, closed public Auth/registration, sanitized evidence refs and reviewed readiness promotion are enforced."
);
