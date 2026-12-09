import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PRODUCTION_AUTH_ACCEPTANCE_FIELDS,
  validateProductionAuthReadinessState,
} from "./production-auth-readiness-policy.mjs";

const readiness = JSON.parse(readFileSync("config/production-auth-readiness.json", "utf8"));
const publication = JSON.parse(readFileSync("config/publication-readiness.json", "utf8"));
const isolation = JSON.parse(readFileSync("config/project-isolation.json", "utf8"));

function clone(value) {
  return structuredClone(value);
}

const unapprovedPublication = { ...publication, production_auth_persistence_approved: false };

function validate(nextReadiness, nextPublication = unapprovedPublication) {
  return validateProductionAuthReadinessState({
    readiness: nextReadiness,
    publication: nextPublication,
    isolation,
  });
}

assert.deepEqual(validate(readiness, publication), [], "Current production readiness record must be valid.");

// Keep synthetic lifecycle cases independent from the current deployment state.
const unapproved = clone(readiness);
unapproved.production_auth_approved = false;
unapproved.observed_vercel_production_state = {
  ...unapproved.observed_vercel_production_state,
  customer_auth_enabled: false,
  customer_auth_acceptance_enabled: false,
  supabase_url_configured: false,
  supabase_publishable_key_configured: false,
  privileged_supabase_key_configured: false,
};

const designated = clone(unapproved);
designated.production_supabase_designated = true;
designated.production_supabase_state = "designated_unbound";
designated.production_supabase_project_ref = "aaaaaaaaaaaaaaaaaaaa";
designated.production_supabase_region = "ap-south-1";
assert.deepEqual(
  validate(designated),
  [],
  "A distinct production Supabase project may remain designated and unbound before protected acceptance."
);

const acceptanceBound = clone(designated);
acceptanceBound.production_supabase_state = "acceptance_bound";
acceptanceBound.observed_vercel_production_state.customer_auth_acceptance_enabled = true;
acceptanceBound.observed_vercel_production_state.supabase_url_configured = true;
acceptanceBound.observed_vercel_production_state.supabase_publishable_key_configured = true;
assert.deepEqual(
  validate(acceptanceBound),
  [],
  "Protected acceptance may bind browser-safe Production Supabase config while public customer Auth stays disabled."
);

const acceptanceWithPublicAuth = clone(acceptanceBound);
acceptanceWithPublicAuth.observed_vercel_production_state.customer_auth_enabled = true;
assert(
  validate(acceptanceWithPublicAuth).some((error) => error.includes("keep public customer Auth disabled")),
  "Protected acceptance must never enable public customer Auth."
);

const acceptanceWithoutAcceptanceFlag = clone(acceptanceBound);
acceptanceWithoutAcceptanceFlag.observed_vercel_production_state.customer_auth_acceptance_enabled = false;
assert(
  validate(acceptanceWithoutAcceptanceFlag).some((error) => error.includes("acceptance_bound requires protected acceptance enabled")),
  "acceptance_bound must require the explicit protected acceptance runtime flag."
);

const acceptanceMissingPublicKey = clone(acceptanceBound);
acceptanceMissingPublicKey.observed_vercel_production_state.supabase_publishable_key_configured = false;
assert(
  validate(acceptanceMissingPublicKey).some((error) => error.includes("browser-safe Production Supabase URL/publishable key")),
  "Protected acceptance must not claim a bound state without the browser-safe publishable key."
);

const reusedDevelopment = clone(designated);
reusedDevelopment.production_supabase_project_ref = isolation.development_supabase_project_ref;
assert(
  validate(reusedDevelopment).some((error) => error.includes("distinct from NIVEDGE Development")),
  "NIVEDGE Development must never be accepted as the production project."
);

const reusedExternal = clone(designated);
reusedExternal.production_supabase_project_ref = isolation.forbidden_supabase_project_refs[0];
assert(
  validate(reusedExternal).some((error) => error.includes("distinct from NIVEDGE Development")),
  "Every externally forbidden project must remain invalid for NIVEDGE production."
);

const prematurelyBound = clone(designated);
prematurelyBound.observed_vercel_production_state.supabase_url_configured = true;
assert(
  validate(prematurelyBound).some((error) => error.includes("designated_unbound production Auth must remain absent")),
  "The designated_unbound state must not silently acquire live Supabase binding."
);

const approvedWithoutEvidence = clone(acceptanceBound);
approvedWithoutEvidence.schema_migrations_verified = false;
approvedWithoutEvidence.production_auth_approved = true;
approvedWithoutEvidence.production_supabase_state = "accepted_bound";
approvedWithoutEvidence.observed_vercel_production_state.customer_auth_acceptance_enabled = false;
approvedWithoutEvidence.observed_vercel_production_state.customer_auth_enabled = true;
assert(
  validate(approvedWithoutEvidence).some((error) => error.includes("requires schema_migrations_verified=true")),
  "Production Auth approval must fail when acceptance evidence is incomplete."
);

const fullyAccepted = clone(acceptanceBound);
fullyAccepted.production_auth_approved = true;
fullyAccepted.production_supabase_state = "accepted_bound";
for (const field of PRODUCTION_AUTH_ACCEPTANCE_FIELDS) {
  fullyAccepted[field] = true;
}
fullyAccepted.observed_vercel_production_state.customer_auth_enabled = true;
fullyAccepted.observed_vercel_production_state.customer_auth_acceptance_enabled = false;
fullyAccepted.observed_vercel_production_state.supabase_url_configured = true;
fullyAccepted.observed_vercel_production_state.supabase_publishable_key_configured = true;
fullyAccepted.observed_vercel_production_state.privileged_supabase_key_configured = false;
const acceptedPublication = clone(publication);
acceptedPublication.production_auth_persistence_approved = true;
assert.deepEqual(
  validate(fullyAccepted, acceptedPublication),
  [],
  "A fully verified distinct production project may transition from protected acceptance to accepted_bound."
);

for (const field of [
  "provider_otp_captcha_verified",
  "public_registration_closed_verified",
  "ordinary_account_session_verified",
  "ordinary_admin_denial_verified",
  "owner_account_session_verified",
  "owner_admin_authorization_verified",
  "session_invalidation_verified",
]) {
  const rejected = clone(fullyAccepted);
  rejected[field] = false;
  assert.deepEqual(
    validate(rejected, acceptedPublication),
    [`Production Auth approval requires ${field}=true.`],
    `Final production Auth approval must require explicit ${field} evidence.`
  );
}

const missingProviderEvidence = clone(fullyAccepted);
delete missingProviderEvidence.provider_otp_captcha_verified;
assert(
  validate(missingProviderEvidence, acceptedPublication).some((error) =>
    error.includes("must define boolean provider_otp_captcha_verified")
  ),
  "The provider OTP CAPTCHA acceptance field must be explicit."
);

const finalWithAcceptanceStillEnabled = clone(fullyAccepted);
finalWithAcceptanceStillEnabled.observed_vercel_production_state.customer_auth_acceptance_enabled = true;
assert(
  validate(finalWithAcceptanceStillEnabled, acceptedPublication).some((error) =>
    error.includes("protected acceptance disabled")
  ),
  "Final public Auth must not coexist with the temporary protected acceptance flag."
);

const inconsistentUndesignated = clone(unapproved);
inconsistentUndesignated.production_supabase_designated = false;
inconsistentUndesignated.production_supabase_state = "not_designated";
inconsistentUndesignated.production_supabase_region = null;
inconsistentUndesignated.production_supabase_project_ref = "bbbbbbbbbbbbbbbbbbbb";
assert(
  validate(inconsistentUndesignated).some((error) => error.includes("must not claim a project ref")),
  "An undesignated environment must not carry a latent project ref."
);

console.log(
  "Production Auth readiness lifecycle tests passed: designation, protected acceptance binding, explicit ordinary/owner authorization evidence and final public activation remain separately fail-closed."
);
