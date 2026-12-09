export const PRODUCTION_AUTH_READINESS_SCHEMA = "nivedge-production-auth-readiness/v3";

export const PRODUCTION_SUPABASE_STATES = Object.freeze([
  "not_designated",
  "designated_unbound",
  "acceptance_bound",
  "accepted_bound",
]);

export const PRODUCTION_AUTH_ACCEPTANCE_FIELDS = Object.freeze([
  "production_supabase_designated",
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
]);

const READINESS_BOOLEAN_FIELDS = Object.freeze([
  "production_auth_approved",
  ...PRODUCTION_AUTH_ACCEPTANCE_FIELDS,
]);

const OBSERVED_BOOLEAN_FIELDS = Object.freeze([
  "customer_auth_enabled",
  "customer_auth_acceptance_enabled",
  "supabase_url_configured",
  "supabase_publishable_key_configured",
  "privileged_supabase_key_configured",
]);

function unique(values) {
  return [...new Set(values)];
}

function validateUnapprovedRuntime(readiness, observed) {
  const errors = [];
  const state = readiness?.production_supabase_state;

  if (observed?.customer_auth_enabled) {
    errors.push("Unapproved production Auth must keep public customer Auth disabled.");
  }
  if (observed?.privileged_supabase_key_configured) {
    errors.push("Production Auth runtime must not configure a privileged Supabase key.");
  }

  if (state === "designated_unbound") {
    if (observed?.customer_auth_acceptance_enabled ||
        observed?.supabase_url_configured ||
        observed?.supabase_publishable_key_configured) {
      errors.push("designated_unbound production Auth must remain absent from the live runtime.");
    }
  } else if (state === "acceptance_bound") {
    if (!observed?.customer_auth_acceptance_enabled ||
        !observed?.supabase_url_configured ||
        !observed?.supabase_publishable_key_configured) {
      errors.push("acceptance_bound requires protected acceptance enabled with browser-safe Production Supabase URL/publishable key.");
    }
  } else {
    errors.push("Unapproved designated production Auth must use designated_unbound or acceptance_bound.");
  }

  return errors;
}

export function validateProductionAuthReadinessState({
  readiness,
  publication,
  isolation,
}) {
  const errors = [];

  if (readiness?.schema !== PRODUCTION_AUTH_READINESS_SCHEMA) {
    errors.push("Production Auth readiness schema changed unexpectedly.");
  }
  if (readiness?.issue !== "#16") {
    errors.push("Production Auth readiness must remain bound to issue #16.");
  }

  for (const field of READINESS_BOOLEAN_FIELDS) {
    if (typeof readiness?.[field] !== "boolean") {
      errors.push(`Production Auth readiness must define boolean ${field}.`);
    }
  }

  const observed = readiness?.observed_vercel_production_state;
  for (const field of OBSERVED_BOOLEAN_FIELDS) {
    if (typeof observed?.[field] !== "boolean") {
      errors.push(`Observed Vercel production state must define boolean ${field}.`);
    }
  }

  if (!PRODUCTION_SUPABASE_STATES.includes(readiness?.production_supabase_state)) {
    errors.push("Production Supabase state must be one of the reviewed lifecycle states.");
  }

  const requiredForbiddenRefs = unique([
    isolation?.development_supabase_project_ref,
    ...(isolation?.forbidden_supabase_project_refs ?? []),
  ].filter(Boolean));

  if (!Array.isArray(readiness?.forbidden_project_refs) ||
      requiredForbiddenRefs.some((ref) => !readiness.forbidden_project_refs.includes(ref))) {
    errors.push("Production Auth readiness must forbid NIVEDGE Development and every externally forbidden Supabase project.");
  }

  if (Array.isArray(readiness?.forbidden_project_refs) &&
      unique(readiness.forbidden_project_refs).length !== readiness.forbidden_project_refs.length) {
    errors.push("Production Auth forbidden project refs must be unique.");
  }

  const designated = readiness?.production_supabase_designated === true;
  const approved = readiness?.production_auth_approved === true;
  const ref = readiness?.production_supabase_project_ref;
  const region = readiness?.production_supabase_region;

  const protectedEvidenceFields = [
    "ordinary_session_verified",
    "ordinary_admin_denial_verified",
    "owner_session_verified",
    "owner_admin_allowlist_verified",
    "signout_invalidation_verified",
  ];
  if (protectedEvidenceFields.some((field) => readiness?.[field] === true) &&
      readiness?.protected_registration_closed_verified !== true) {
    errors.push(
      "Protected Auth acceptance evidence cannot advance until closed registration is verified."
    );
  }
  if (protectedEvidenceFields.some((field) => readiness?.[field] === true) &&
      !approved &&
      readiness?.production_supabase_state !== "acceptance_bound") {
    errors.push(
      "Protected Auth acceptance evidence may advance only while the production Auth lifecycle is acceptance_bound."
    );
  }
  if (readiness?.ordinary_admin_denial_verified === true &&
      readiness?.ordinary_session_verified !== true) {
    errors.push(
      "Ordinary-user admin denial evidence requires an authenticated ordinary session first."
    );
  }
  if (readiness?.owner_admin_allowlist_verified === true &&
      readiness?.owner_session_verified !== true) {
    errors.push(
      "Owner admin allowlist evidence requires an authenticated owner session first."
    );
  }

  if (!designated) {
    if (readiness?.production_supabase_state !== "not_designated") {
      errors.push("An undesignated production Supabase environment must use state not_designated.");
    }
    if (ref !== null || region !== null) {
      errors.push("An undesignated production Supabase environment must not claim a project ref or region.");
    }
    if (approved) {
      errors.push("Production Auth cannot be approved before a production Supabase environment is designated.");
    }
  } else {
    if (typeof ref !== "string" || !/^[a-z0-9]{20}$/.test(ref)) {
      errors.push("A designated production Supabase environment requires a valid 20-character project ref.");
    } else if (readiness.forbidden_project_refs?.includes(ref)) {
      errors.push("Production Supabase must be distinct from NIVEDGE Development and every forbidden external project.");
    }

    if (typeof region !== "string" || region.length < 3) {
      errors.push("A designated production Supabase environment requires an explicit region.");
    }

    if (approved && readiness?.production_supabase_state !== "accepted_bound") {
      errors.push("Approved production Auth must use accepted_bound.");
    }
    if (!approved && readiness?.production_supabase_state === "accepted_bound") {
      errors.push("accepted_bound requires production Auth approval.");
    }
  }

  if (!approved) {
    if (publication?.production_auth_persistence_approved !== false) {
      errors.push("Publication readiness cannot approve production Auth/persistence while the Auth gate is open.");
    }
    if (designated) {
      errors.push(...validateUnapprovedRuntime(readiness, observed));
    } else if (observed?.customer_auth_enabled ||
               observed?.customer_auth_acceptance_enabled ||
               observed?.supabase_url_configured ||
               observed?.supabase_publishable_key_configured ||
               observed?.privileged_supabase_key_configured) {
      errors.push("Undesignated production Auth must have no live runtime binding.");
    }
  } else {
    for (const field of PRODUCTION_AUTH_ACCEPTANCE_FIELDS) {
      if (readiness?.[field] !== true) {
        errors.push(`Production Auth approval requires ${field}=true.`);
      }
    }

    if (publication?.production_auth_persistence_approved !== true) {
      errors.push("Publication readiness must agree when production Auth/persistence is approved.");
    }

    if (!observed?.customer_auth_enabled ||
        observed?.customer_auth_acceptance_enabled ||
        !observed?.supabase_url_configured ||
        !observed?.supabase_publishable_key_configured ||
        observed?.privileged_supabase_key_configured) {
      errors.push("Approved production Auth requires public customer Auth + browser-safe Supabase config, protected acceptance disabled, and no privileged Supabase key.");
    }
  }

  return errors;
}
