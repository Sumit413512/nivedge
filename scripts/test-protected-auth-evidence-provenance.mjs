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

assert.deepEqual(validate(evidence), [], "Current uncollected evidence record must be valid.");

const collected = clone(evidence);
collected.status = "collected_unreviewed";
collected.git_sha = "a".repeat(40);
collected.protected_deployment_id = "dpl_ProtectedAcceptance123";
collected.started_at_utc = "2026-12-09T18:00:00.000Z";
collected.completed_at_utc = "2026-12-09T18:15:00.000Z";
collected.readiness_state_during_run = "acceptance_bound";
collected.public_auth_enabled_during_run = false;
collected.public_registration_enabled_during_run = false;
collected.acceptance_mode_enabled_during_run = true;
collected.supabase_url_bound_during_run = true;
collected.supabase_publishable_key_bound_during_run = true;
collected.privileged_supabase_key_bound_during_run = false;
collected.checks.protected_registration_closed_verified = {
  passed: true,
  evidence_ref: "issue-16:protected-registration-closed",
};
assert.deepEqual(
  validate(collected),
  [],
  "Sanitized acceptance_bound evidence may be collected before readiness review."
);

for (const [field, value, expected] of [
  ["readiness_state_during_run", "designated_unbound", "acceptance_bound"],
  ["public_auth_enabled_during_run", true, "public customer Auth disabled"],
  ["public_registration_enabled_during_run", true, "public registration disabled"],
  ["acceptance_mode_enabled_during_run", false, "acceptance mode"],
  ["supabase_url_bound_during_run", false, "browser-safe Production Supabase URL"],
  ["supabase_publishable_key_bound_during_run", false, "browser-safe Production Supabase URL"],
  ["privileged_supabase_key_bound_during_run", true, "privileged Supabase key"],
]) {
  const invalid = clone(collected);
  invalid[field] = value;
  assert(
    validate(invalid).some((error) => error.includes(expected)),
    `Collected protected Auth evidence must reject invalid run context: ${field}`
  );
}

const wrongProject = clone(collected);
wrongProject.production_supabase_project_ref = isolation.development_supabase_project_ref;
assert(
  validate(wrongProject).some((error) => error.includes("designated NIVEDGE Production")),
  "Protected Auth evidence must never point at NIVEDGE Development."
);

const leakedToken = clone(collected);
leakedToken.checks.protected_registration_closed_verified.evidence_ref = "access_token=secret";
assert(
  validate(leakedToken).some((error) => error.includes("sensitive/PII material")),
  "Evidence references must reject token-like material."
);

const leakedEmail = clone(collected);
leakedEmail.checks.protected_registration_closed_verified.evidence_ref = "tester@example.com";
assert(
  validate(leakedEmail).some((error) => error.includes("sensitive/PII material")),
  "Public evidence references must reject email addresses."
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
  "Reviewed sanitized acceptance_bound evidence may support role-separation readiness fields."
);

assert(
  validate(collected, promoted).some((error) =>
    error.includes("requires reviewed protected Auth evidence")
  ),
  "Readiness booleans cannot be promoted from unreviewed evidence."
);

const missingProof = clone(reviewed);
missingProof.checks.owner_admin_allowlist_verified = { passed: false, evidence_ref: null };
assert(
  validate(missingProof, promoted).some((error) =>
    error.includes("owner_admin_allowlist_verified=true requires matching passing")
  ),
  "Owner-admin readiness cannot be promoted without matching passing evidence."
);

console.log(
  "Protected Auth evidence provenance tests passed: acceptance_bound run context, exact host/project/deployment metadata, browser-safe binding, closed public Auth/registration, no privileged key, sanitized references and reviewed promotion are enforced."
);
