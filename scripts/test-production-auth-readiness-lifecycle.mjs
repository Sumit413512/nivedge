import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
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
  "A distinct production Supabase project may be designated before production Auth approval while runtime binding stays absent."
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
  validate(acceptanceWithPublicAuth).some((error) =>
    error.includes("keep public customer Auth disabled")
  ),
  "Protected acceptance must never enable public customer Auth."
);

const acceptanceWithoutAcceptanceFlag = clone(acceptanceBound);
acceptanceWithoutAcceptanceFlag.observed_vercel_production_state.customer_auth_acceptance_enabled = false;
assert(
  validate(acceptanceWithoutAcceptanceFlag).some((error) =>
    error.includes("acceptance_bound requires protected acceptance enabled")
  ),
  "acceptance_bound requires the explicit protected acceptance runtime flag."
);

const acceptanceMissingPublishableKey = clone(acceptanceBound);
acceptanceMissingPublishableKey.observed_vercel_production_state.supabase_publishable_key_configured = false;
assert(
  validate(acceptanceMissingPublishableKey).some((error) =>
    error.includes("browser-safe Production Supabase URL/publishable key")
  ),
  "Protected acceptance must not claim bound state without the browser-safe publishable key."
);

const acceptanceWithPrivilegedKey = clone(acceptanceBound);
acceptanceWithPrivilegedKey.observed_vercel_production_state.privileged_supabase_key_configured = true;
assert(
  validate(acceptanceWithPrivilegedKey).some((error) =>
    error.includes("must not configure a privileged Supabase key")
  ),
  "Protected acceptance must never bind a privileged Supabase key."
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
for (const field of [
  "schema_migrations_verified",
  "rls_and_grants_verified",
  "security_advisors_verified",
  "performance_advisors_verified",
  "health_checks_verified",
  "backup_restore_verified",
  "turnstile_production_verified",
  "provider_otp_captcha_verified",
  "email_otp_delivery_verified",
  "domain_browser_acceptance_verified",
  "protected_registration_closed_verified",
  "ordinary_session_verified",
  "ordinary_admin_denial_verified",
  "owner_session_verified",
  "owner_admin_allowlist_verified",
  "signout_invalidation_verified",
  "secret_custody_verified",
  "incident_rollback_verified",
]) {
  fullyAccepted[field] = true;
}
fullyAccepted.observed_vercel_production_state.customer_auth_enabled = true;
fullyAccepted.observed_vercel_production_state.customer_auth_acceptance_enabled = false;
fullyAccepted.observed_vercel_production_state.supabase_url_configured = true;
fullyAccepted.observed_vercel_production_state.supabase_publishable_key_configured = true;
const acceptedPublication = clone(publication);
acceptedPublication.production_auth_persistence_approved = true;
assert.deepEqual(
  validate(fullyAccepted, acceptedPublication),
  [],
  "A fully verified distinct production project may transition to accepted_bound."
);

const finalWithAcceptanceStillEnabled = clone(fullyAccepted);
finalWithAcceptanceStillEnabled.observed_vercel_production_state.customer_auth_acceptance_enabled = true;
assert(
  validate(finalWithAcceptanceStillEnabled, acceptedPublication).some((error) =>
    error.includes("protected acceptance disabled")
  ),
  "Final public Auth must disable the temporary protected acceptance flag."
);

const impossibleOrdinaryDenial = clone(designated);
impossibleOrdinaryDenial.protected_registration_closed_verified = true;
impossibleOrdinaryDenial.ordinary_admin_denial_verified = true;
assert(
  validate(impossibleOrdinaryDenial).some((error) =>
    error.includes("authenticated ordinary session first")
  ),
  "Ordinary admin-denial evidence must not exist without a verified ordinary session."
);

const impossibleOwnerApproval = clone(designated);
impossibleOwnerApproval.protected_registration_closed_verified = true;
impossibleOwnerApproval.owner_admin_allowlist_verified = true;
assert(
  validate(impossibleOwnerApproval).some((error) =>
    error.includes("authenticated owner session first")
  ),
  "Owner admin-allowlist evidence must not exist without a verified owner session."
);

const evidenceBeforeClosedRegistration = clone(designated);
evidenceBeforeClosedRegistration.ordinary_session_verified = true;
assert(
  validate(evidenceBeforeClosedRegistration).some((error) =>
    error.includes("closed registration is verified")
  ),
  "Protected hosted session evidence must not advance before registration-closed acceptance."
);

const evidenceOutsideAcceptanceBound = clone(designated);
evidenceOutsideAcceptanceBound.protected_registration_closed_verified = true;
evidenceOutsideAcceptanceBound.ordinary_session_verified = true;
assert(
  validate(evidenceOutsideAcceptanceBound).some((error) =>
    error.includes("lifecycle is acceptance_bound")
  ),
  "Real protected-session evidence must be recorded only from the explicit acceptance_bound lifecycle."
);

const approvalMissingRoleSeparation = clone(fullyAccepted);
approvalMissingRoleSeparation.ordinary_admin_denial_verified = false;
assert(
  validate(approvalMissingRoleSeparation, acceptedPublication).some((error) =>
    error.includes("requires ordinary_admin_denial_verified=true")
  ),
  "Final Auth approval must explicitly prove that an ordinary account cannot enter admin."
);

const approvalMissingOwnerAuthorization = clone(fullyAccepted);
approvalMissingOwnerAuthorization.owner_admin_allowlist_verified = false;
assert(
  validate(approvalMissingOwnerAuthorization, acceptedPublication).some((error) =>
    error.includes("requires owner_admin_allowlist_verified=true")
  ),
  "Final Auth approval must explicitly prove server-side owner/admin authorization."
);

const missingProviderEvidence = clone(fullyAccepted);
delete missingProviderEvidence.provider_otp_captcha_verified;
assert(
  validate(missingProviderEvidence, acceptedPublication).some((error) => error.includes("must define boolean provider_otp_captcha_verified")),
  "The provider OTP CAPTCHA acceptance field must be explicit."
);
const rejectedProviderEvidence = clone(fullyAccepted);
rejectedProviderEvidence.provider_otp_captcha_verified = false;
assert.deepEqual(
  validate(rejectedProviderEvidence, acceptedPublication),
  ["Production Auth approval requires provider_otp_captcha_verified=true."],
  "App Turnstile verification never substitutes for CAPTCHA enforcement at the OTP provider."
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
  "Production Auth readiness lifecycle tests passed: designation, protected acceptance binding, hosted ordinary-vs-owner evidence and final public activation remain separately fail-closed."
);
