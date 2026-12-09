export const PROTECTED_AUTH_EVIDENCE_SCHEMA =
  "nivedge-protected-auth-acceptance-evidence/v1";

export const PROTECTED_AUTH_EVIDENCE_STATUSES = Object.freeze([
  "not_collected",
  "collected_unreviewed",
  "reviewed",
]);

export const PROTECTED_AUTH_EVIDENCE_FIELDS = Object.freeze([
  "protected_registration_closed_verified",
  "ordinary_session_verified",
  "ordinary_admin_denial_verified",
  "owner_session_verified",
  "owner_admin_allowlist_verified",
  "signout_invalidation_verified",
]);

function validIsoInstant(value) {
  if (typeof value !== "string") return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}

function validEvidenceRef(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 240 || /[\r\n]/.test(value)) {
    return false;
  }
  if (/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(value)) return false;
  return !/(?:access_token|refresh_token|session_cookie|captcha_token|otp_value|authorization:|bearer\s|sb_secret_)/i.test(value);
}

export function validateProtectedAuthAcceptanceEvidence({
  evidence,
  readiness,
  isolation,
}) {
  const errors = [];

  if (evidence?.schema !== PROTECTED_AUTH_EVIDENCE_SCHEMA) {
    errors.push("Protected Auth evidence schema changed unexpectedly.");
  }
  if (evidence?.issue !== "#16") {
    errors.push("Protected Auth evidence must remain bound to issue #16.");
  }
  if (evidence?.canonical_host !== isolation?.canonical_domain) {
    errors.push("Protected Auth evidence must remain bound to the canonical NIVEDGE host.");
  }
  if (evidence?.production_supabase_project_ref !== readiness?.production_supabase_project_ref) {
    errors.push("Protected Auth evidence must reference the designated NIVEDGE Production Supabase project.");
  }
  if (!PROTECTED_AUTH_EVIDENCE_STATUSES.includes(evidence?.status)) {
    errors.push("Protected Auth evidence status must use a reviewed lifecycle state.");
  }

  const checks = evidence?.checks;
  for (const field of PROTECTED_AUTH_EVIDENCE_FIELDS) {
    const check = checks?.[field];
    if (!check || typeof check.passed !== "boolean") {
      errors.push(`Protected Auth evidence must define boolean checks.${field}.passed.`);
      continue;
    }
    if (check.evidence_ref !== null && !validEvidenceRef(check.evidence_ref)) {
      errors.push(`Protected Auth evidence reference for ${field} is invalid or may contain sensitive/PII material.`);
    }
    if (check.passed && !validEvidenceRef(check.evidence_ref)) {
      errors.push(`Passing protected Auth evidence for ${field} requires a sanitized evidence_ref.`);
    }
  }

  const anyPassed = PROTECTED_AUTH_EVIDENCE_FIELDS.some(
    (field) => checks?.[field]?.passed === true
  );

  const runFields = [
    "git_sha",
    "protected_deployment_id",
    "started_at_utc",
    "completed_at_utc",
    "readiness_state_during_run",
    "public_auth_enabled_during_run",
    "public_registration_enabled_during_run",
    "acceptance_mode_enabled_during_run",
    "supabase_url_bound_during_run",
    "supabase_publishable_key_bound_during_run",
    "privileged_supabase_key_bound_during_run",
  ];

  if (evidence?.status === "not_collected") {
    for (const field of runFields) {
      if (evidence?.[field] !== null) {
        errors.push(`Uncollected protected Auth evidence must keep ${field}=null.`);
      }
    }
    if (anyPassed) {
      errors.push("Uncollected protected Auth evidence cannot contain passing checks.");
    }
  } else {
    if (typeof evidence?.git_sha !== "string" || !/^[0-9a-f]{40}$/.test(evidence.git_sha)) {
      errors.push("Collected protected Auth evidence requires an exact 40-character Git SHA.");
    }
    if (typeof evidence?.protected_deployment_id !== "string" ||
        !/^dpl_[A-Za-z0-9]+$/.test(evidence.protected_deployment_id)) {
      errors.push("Collected protected Auth evidence requires an exact protected Vercel deployment ID.");
    }
    if (!validIsoInstant(evidence?.started_at_utc) || !validIsoInstant(evidence?.completed_at_utc)) {
      errors.push("Collected protected Auth evidence requires canonical UTC start/end timestamps.");
    } else if (Date.parse(evidence.completed_at_utc) < Date.parse(evidence.started_at_utc)) {
      errors.push("Protected Auth evidence completion cannot precede its start time.");
    }

    if (evidence?.readiness_state_during_run !== "acceptance_bound") {
      errors.push("Protected Auth evidence is valid only when the run occurred in readiness state acceptance_bound.");
    }
    if (evidence?.public_auth_enabled_during_run !== false) {
      errors.push("Protected Auth acceptance must run with public customer Auth disabled.");
    }
    if (evidence?.public_registration_enabled_during_run !== false) {
      errors.push("Protected Auth acceptance must run with public registration disabled.");
    }
    if (evidence?.acceptance_mode_enabled_during_run !== true) {
      errors.push("Collected protected Auth evidence requires the protected acceptance mode to be explicitly enabled.");
    }
    if (evidence?.supabase_url_bound_during_run !== true ||
        evidence?.supabase_publishable_key_bound_during_run !== true) {
      errors.push("acceptance_bound evidence requires browser-safe Production Supabase URL and publishable key binding.");
    }
    if (evidence?.privileged_supabase_key_bound_during_run !== false) {
      errors.push("Protected Auth acceptance evidence is invalid if a privileged Supabase key was bound.");
    }
  }

  for (const field of PROTECTED_AUTH_EVIDENCE_FIELDS) {
    if (readiness?.[field] === true) {
      if (evidence?.status !== "reviewed") {
        errors.push(`Readiness ${field}=true requires reviewed protected Auth evidence.`);
      }
      if (checks?.[field]?.passed !== true || !validEvidenceRef(checks?.[field]?.evidence_ref)) {
        errors.push(`Readiness ${field}=true requires matching passing protected Auth evidence.`);
      }
    }
  }

  if (readiness?.production_auth_approved === true && evidence?.status !== "reviewed") {
    errors.push("Final production Auth approval requires reviewed protected Auth evidence.");
  }

  return errors;
}
