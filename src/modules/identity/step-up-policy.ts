import type { Capability } from "./capabilities";
import type { VerifiedIdentity } from "./auth-context";

export interface StepUpRequirement {
  assuranceLevel: "aal2";
  authenticationMethod: "totp";
  maxAgeSeconds: number;
}

const stepUpRequirements: Partial<Record<Capability, StepUpRequirement>> = {
  "expert.publish_research": {
    assuranceLevel: "aal2",
    authenticationMethod: "totp",
    maxAgeSeconds: 900
  },
  "broker.connect": {
    assuranceLevel: "aal2",
    authenticationMethod: "totp",
    maxAgeSeconds: 600
  },
  "broker.disconnect": {
    assuranceLevel: "aal2",
    authenticationMethod: "totp",
    maxAgeSeconds: 600
  },
  "execution.confirm_live": {
    assuranceLevel: "aal2",
    authenticationMethod: "totp",
    maxAgeSeconds: 300
  },
  "compliance.approve_expert": {
    assuranceLevel: "aal2",
    authenticationMethod: "totp",
    maxAgeSeconds: 600
  },
  "compliance.suspend_expert": {
    assuranceLevel: "aal2",
    authenticationMethod: "totp",
    maxAgeSeconds: 600
  },
  "performance.publish_claim": {
    assuranceLevel: "aal2",
    authenticationMethod: "totp",
    maxAgeSeconds: 600
  }
};

export type StepUpFailureReason =
  | "aal2_required"
  | "totp_required"
  | "totp_too_old"
  | "totp_timestamp_invalid";

export type StepUpEvaluation =
  | { satisfied: true; requirement?: StepUpRequirement }
  | { satisfied: false; requirement: StepUpRequirement; reason: StepUpFailureReason };

const clockSkewToleranceSeconds = 30;

export function getStepUpRequirement(capability: Capability): StepUpRequirement | undefined {
  return stepUpRequirements[capability];
}

/**
 * Evaluates high-risk step-up from signed Supabase JWT claims only.
 * Signed AMR timestamps establish freshness; array order is not reliable.
 * Multiple methods may legitimately have the same whole-second timestamp.
 * `iat` is intentionally not used as a reauthentication timestamp because token
 * refresh can advance it without proving a new high-assurance challenge.
 */
export type StepUpIdentityEvidence =
  Pick<VerifiedIdentity, "assuranceLevel" | "authenticationMethods"> &
  Partial<Pick<VerifiedIdentity, "userId" | "email" | "appMetadata">>;

export function evaluateStepUp(
  identity: StepUpIdentityEvidence,
  capability: Capability,
  nowEpochSeconds = Math.floor(Date.now() / 1000)
): StepUpEvaluation {
  const requirement = getStepUpRequirement(capability);
  if (!requirement) return { satisfied: true };

  if (identity.assuranceLevel !== requirement.assuranceLevel) {
    return { satisfied: false, requirement, reason: "aal2_required" };
  }

  const methods=identity.authenticationMethods;
  if(!Number.isSafeInteger(nowEpochSeconds)||nowEpochSeconds<0||
    methods.length>32||methods.some(m=>!Number.isSafeInteger(m.timestamp)||m.timestamp<0||m.timestamp>nowEpochSeconds+clockSkewToleranceSeconds)) {
    return { satisfied: false, requirement, reason: "totp_timestamp_invalid" };
  }
  const latestTimestamp=Math.max(-1,...methods.map(m=>m.timestamp));
  const latestMethod=methods.find(m=>m.method===requirement.authenticationMethod&&m.timestamp===latestTimestamp);
  if (!latestMethod) {
    return { satisfied: false, requirement, reason: "totp_required" };
  }

  const ageSeconds = nowEpochSeconds - latestMethod.timestamp;
  if (ageSeconds < -clockSkewToleranceSeconds) {
    return { satisfied: false, requirement, reason: "totp_timestamp_invalid" };
  }

  if (ageSeconds > requirement.maxAgeSeconds) {
    return { satisfied: false, requirement, reason: "totp_too_old" };
  }

  return { satisfied: true, requirement };
}

export class StepUpAuthenticationRequiredError extends Error {
  readonly capability: Capability;
  readonly reason: StepUpFailureReason;
  readonly requirement: StepUpRequirement;

  constructor(capability: Capability, reason: StepUpFailureReason, requirement: StepUpRequirement) {
    super(`Recent TOTP step-up authentication is required for ${capability}.`);
    this.name = "StepUpAuthenticationRequiredError";
    this.capability = capability;
    this.reason = reason;
    this.requirement = requirement;
  }
}

export function requireStepUp(
  identity: VerifiedIdentity,
  capability: Capability,
  nowEpochSeconds?: number
): void {
  const evaluation = evaluateStepUp(identity, capability, nowEpochSeconds);
  if (!evaluation.satisfied) {
    throw new StepUpAuthenticationRequiredError(capability, evaluation.reason, evaluation.requirement);
  }
}
