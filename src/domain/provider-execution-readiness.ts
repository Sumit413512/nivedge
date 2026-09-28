import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export interface ProviderExecutionRequirements {
  readonly providerCode: string;
  readonly policyReference: string;
  readonly serverCredentialRequired: boolean;
  readonly staticIpRequiredForOrderMutation: boolean;
}

export interface ProviderExecutionEnvironmentEvidence {
  readonly providerCode: string;
  readonly checkedAt: string;
  readonly evidenceReference: string;
  readonly liveAccessApproved: boolean;
  readonly serverCredentialConfigured: boolean;
  readonly outboundStaticIp?: string;
  readonly registeredStaticIps?: readonly string[];
  readonly staticIpEvidenceReference?: string;
}

export interface ProviderExecutionReadinessInput {
  readonly requirements: ProviderExecutionRequirements;
  readonly environment: ProviderExecutionEnvironmentEvidence;
  readonly evaluatedAt: string;
}

export const providerExecutionReadinessBlockCodes = [
  "live_access_not_approved",
  "server_credential_missing",
  "static_ip_evidence_missing",
  "outbound_static_ip_not_registered"
] as const;

export type ProviderExecutionReadinessBlockCode =
  (typeof providerExecutionReadinessBlockCodes)[number];

export interface ProviderExecutionReadinessBlocker {
  readonly code: ProviderExecutionReadinessBlockCode;
  readonly message: string;
}

export type ProviderExecutionReadinessEvaluation =
  | {
      readonly allowed: true;
      readonly providerCode: string;
      readonly evaluatedAt: string;
      readonly policyReference: string;
      readonly environmentEvidenceReference: string;
      readonly staticIpRequiredForOrderMutation: boolean;
      readonly staticIpEvidenceReference?: string;
      readonly outboundStaticIp?: string;
      readonly matchedRegisteredStaticIp?: string;
    }
  | {
      readonly allowed: false;
      readonly providerCode: string;
      readonly evaluatedAt: string;
      readonly blockers: readonly ProviderExecutionReadinessBlocker[];
    };

export type ProviderExecutionReadinessPermit = Extract<
  ProviderExecutionReadinessEvaluation,
  { readonly allowed: true }
>;

export class ProviderExecutionNotReadyError extends Error {
  readonly blockers: readonly ProviderExecutionReadinessBlocker[];

  constructor(blockers: readonly ProviderExecutionReadinessBlocker[]) {
    super(
      `Provider execution readiness blocked live submission: ${blockers
        .map((blocker) => blocker.code)
        .join(", ")}.`
    );
    this.name = "ProviderExecutionNotReadyError";
    this.blockers = blockers;
  }
}

function normalizeOptionalText(
  value: string | undefined,
  name: string
): string | undefined {
  return value === undefined ? undefined : requireNonEmptyText(value, name);
}

function normalizeRegisteredStaticIps(
  values: readonly string[] | undefined
): readonly string[] | undefined {
  if (values === undefined) return undefined;
  if (!Array.isArray(values)) {
    throw new TypeError("environment.registeredStaticIps must be an array.");
  }

  return [
    ...new Set(
      values.map((value, index) =>
        requireNonEmptyText(
          value,
          `environment.registeredStaticIps[${index}]`
        )
      )
    )
  ];
}

function appendBlocker(
  blockers: ProviderExecutionReadinessBlocker[],
  code: ProviderExecutionReadinessBlockCode,
  message: string
): void {
  blockers.push({ code, message });
}

/**
 * Evaluates whether the provider-specific live execution environment is ready
 * at the exact dispatch instant. This proves deployment/configuration
 * prerequisites only; it does not authorize the user, validate the order,
 * satisfy kill controls or call a broker.
 */
export function evaluateProviderExecutionReadiness(
  input: ProviderExecutionReadinessInput
): ProviderExecutionReadinessEvaluation {
  const evaluatedAt = requireIso8601Timestamp(
    input.evaluatedAt,
    "evaluatedAt"
  );
  const providerCode = requireNonEmptyText(
    input.requirements.providerCode,
    "requirements.providerCode"
  );
  const policyReference = requireNonEmptyText(
    input.requirements.policyReference,
    "requirements.policyReference"
  );

  if (input.environment.providerCode !== providerCode) {
    throw new TypeError(
      "Provider execution environment does not match requirements.providerCode."
    );
  }

  const checkedAt = requireIso8601Timestamp(
    input.environment.checkedAt,
    "environment.checkedAt"
  );

  if (
    iso8601TimestampMs(checkedAt, "environment.checkedAt") !==
    iso8601TimestampMs(evaluatedAt, "evaluatedAt")
  ) {
    throw new TypeError(
      "Provider execution environment must be checked at the dispatch evaluation timestamp."
    );
  }

  const environmentEvidenceReference = requireNonEmptyText(
    input.environment.evidenceReference,
    "environment.evidenceReference"
  );
  const outboundStaticIp = normalizeOptionalText(
    input.environment.outboundStaticIp,
    "environment.outboundStaticIp"
  );
  const registeredStaticIps = normalizeRegisteredStaticIps(
    input.environment.registeredStaticIps
  );
  const staticIpEvidenceReference = normalizeOptionalText(
    input.environment.staticIpEvidenceReference,
    "environment.staticIpEvidenceReference"
  );

  const blockers: ProviderExecutionReadinessBlocker[] = [];

  if (!input.environment.liveAccessApproved) {
    appendBlocker(
      blockers,
      "live_access_not_approved",
      "Provider live execution access has not been explicitly approved."
    );
  }

  if (
    input.requirements.serverCredentialRequired &&
    !input.environment.serverCredentialConfigured
  ) {
    appendBlocker(
      blockers,
      "server_credential_missing",
      "Required server-side provider credential is not configured."
    );
  }

  let matchedRegisteredStaticIp: string | undefined;

  if (input.requirements.staticIpRequiredForOrderMutation) {
    if (
      outboundStaticIp === undefined ||
      registeredStaticIps === undefined ||
      registeredStaticIps.length === 0 ||
      staticIpEvidenceReference === undefined
    ) {
      appendBlocker(
        blockers,
        "static_ip_evidence_missing",
        "Provider requires registered static-IP evidence for order mutation."
      );
    } else {
      matchedRegisteredStaticIp = registeredStaticIps.find(
        (registeredIp) => registeredIp === outboundStaticIp
      );

      if (matchedRegisteredStaticIp === undefined) {
        appendBlocker(
          blockers,
          "outbound_static_ip_not_registered",
          "Observed outbound static IP is not present in the provider registration evidence."
        );
      }
    }
  }

  if (blockers.length > 0) {
    return {
      allowed: false,
      providerCode,
      evaluatedAt,
      blockers
    };
  }

  return {
    allowed: true,
    providerCode,
    evaluatedAt,
    policyReference,
    environmentEvidenceReference,
    staticIpRequiredForOrderMutation:
      input.requirements.staticIpRequiredForOrderMutation,
    ...(staticIpEvidenceReference === undefined
      ? {}
      : { staticIpEvidenceReference }),
    ...(outboundStaticIp === undefined ? {} : { outboundStaticIp }),
    ...(matchedRegisteredStaticIp === undefined
      ? {}
      : { matchedRegisteredStaticIp })
  };
}

export function requireProviderExecutionReadinessForLiveSubmission(
  input: ProviderExecutionReadinessInput
): ProviderExecutionReadinessPermit {
  const evaluation = evaluateProviderExecutionReadiness(input);
  if (!evaluation.allowed) {
    throw new ProviderExecutionNotReadyError(evaluation.blockers);
  }
  return evaluation;
}
