import type { ExecutionIntent } from "./execution";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export const executionControlScopes = [
  "global",
  "provider",
  "account_connection",
  "opportunity"
] as const;

export type ExecutionControlScope = (typeof executionControlScopes)[number];

interface ExecutionControlBase {
  readonly enabled: boolean;
  readonly controlReference: string;
  readonly checkedAt: string;
  readonly disabledReason?: string;
}

export interface GlobalExecutionControl extends ExecutionControlBase {
  readonly scope: "global";
}

export interface ProviderExecutionControl extends ExecutionControlBase {
  readonly scope: "provider";
  readonly providerCode: string;
}

export interface AccountExecutionControl extends ExecutionControlBase {
  readonly scope: "account_connection";
  readonly brokerConnectionId: string;
}

export interface OpportunityExecutionControl extends ExecutionControlBase {
  readonly scope: "opportunity";
  readonly opportunityVersionId: string;
}

export interface ExecutionControlSnapshot {
  readonly global: GlobalExecutionControl;
  readonly provider: ProviderExecutionControl;
  readonly accountConnection: AccountExecutionControl;
  readonly opportunity: OpportunityExecutionControl;
}

export interface ExecutionControlEvaluationInput {
  readonly intent: ExecutionIntent;
  readonly providerCode: string;
  readonly controls: ExecutionControlSnapshot;
  readonly evaluatedAt: string;
}

export interface BlockingExecutionControl {
  readonly scope: ExecutionControlScope;
  readonly controlReference: string;
  readonly disabledReason: string;
  readonly checkedAt: string;
}

export type ExecutionControlEvaluation =
  | {
      readonly allowed: true;
      readonly executionIntentId: string;
      readonly providerCode: string;
      readonly brokerConnectionId: string;
      readonly opportunityVersionId: string;
      readonly evaluatedAt: string;
      readonly controlReferences: readonly string[];
    }
  | {
      readonly allowed: false;
      readonly evaluatedAt: string;
      readonly blockingControls: readonly BlockingExecutionControl[];
    };

export class LiveExecutionDisabledError extends Error {
  readonly blockingControls: readonly BlockingExecutionControl[];

  constructor(blockingControls: readonly BlockingExecutionControl[]) {
    super(
      `Live execution is disabled by control scope(s): ${blockingControls
        .map((control) => control.scope)
        .join(", ")}.`
    );
    this.name = "LiveExecutionDisabledError";
    this.blockingControls = blockingControls;
  }
}

function requireControlScope(
  actual: ExecutionControlScope,
  expected: ExecutionControlScope
): void {
  if (actual !== expected) {
    throw new TypeError(
      `Execution control scope mismatch: expected ${expected}, received ${actual}.`
    );
  }
}

function normalizeControlBase(
  control: ExecutionControlBase,
  evaluatedAt: string,
  name: string
): {
  readonly controlReference: string;
  readonly checkedAt: string;
  readonly disabledReason?: string;
} {
  const checkedAt = requireIso8601Timestamp(
    control.checkedAt,
    `${name}.checkedAt`
  );

  if (
    iso8601TimestampMs(checkedAt, `${name}.checkedAt`) >
    iso8601TimestampMs(evaluatedAt, "evaluatedAt")
  ) {
    throw new TypeError(`${name}.checkedAt cannot be later than evaluatedAt.`);
  }

  const controlReference = requireNonEmptyText(
    control.controlReference,
    `${name}.controlReference`
  );

  if (!control.enabled) {
    return {
      controlReference,
      checkedAt,
      disabledReason: requireNonEmptyText(
        control.disabledReason ?? "",
        `${name}.disabledReason`
      )
    };
  }

  return { controlReference, checkedAt };
}

/**
 * Evaluates all independent live-execution kill controls against the exact
 * provider, broker connection and immutable opportunity version being used.
 * Any disabled control blocks submission; control data is never inferred.
 */
export function evaluateExecutionControls(
  input: ExecutionControlEvaluationInput
): ExecutionControlEvaluation {
  const evaluatedAt = requireIso8601Timestamp(
    input.evaluatedAt,
    "evaluatedAt"
  );
  const providerCode = requireNonEmptyText(input.providerCode, "providerCode");

  requireControlScope(input.controls.global.scope, "global");
  requireControlScope(input.controls.provider.scope, "provider");
  requireControlScope(
    input.controls.accountConnection.scope,
    "account_connection"
  );
  requireControlScope(input.controls.opportunity.scope, "opportunity");

  if (input.controls.provider.providerCode !== providerCode) {
    throw new TypeError(
      "Provider execution control does not match the requested providerCode."
    );
  }

  if (
    input.controls.accountConnection.brokerConnectionId !==
    input.intent.brokerConnectionId
  ) {
    throw new TypeError(
      "Account execution control does not match the execution intent brokerConnectionId."
    );
  }

  if (
    input.controls.opportunity.opportunityVersionId !==
    input.intent.opportunityVersionId
  ) {
    throw new TypeError(
      "Opportunity execution control does not match the execution intent opportunityVersionId."
    );
  }

  const evaluatedControls = [
    {
      scope: "global" as const,
      enabled: input.controls.global.enabled,
      ...normalizeControlBase(
        input.controls.global,
        evaluatedAt,
        "controls.global"
      )
    },
    {
      scope: "provider" as const,
      enabled: input.controls.provider.enabled,
      ...normalizeControlBase(
        input.controls.provider,
        evaluatedAt,
        "controls.provider"
      )
    },
    {
      scope: "account_connection" as const,
      enabled: input.controls.accountConnection.enabled,
      ...normalizeControlBase(
        input.controls.accountConnection,
        evaluatedAt,
        "controls.accountConnection"
      )
    },
    {
      scope: "opportunity" as const,
      enabled: input.controls.opportunity.enabled,
      ...normalizeControlBase(
        input.controls.opportunity,
        evaluatedAt,
        "controls.opportunity"
      )
    }
  ];

  const blockingControls = evaluatedControls
    .filter((control) => !control.enabled)
    .map((control) => ({
      scope: control.scope,
      controlReference: control.controlReference,
      disabledReason: control.disabledReason!,
      checkedAt: control.checkedAt
    }));

  if (blockingControls.length > 0) {
    return {
      allowed: false,
      evaluatedAt,
      blockingControls
    };
  }

  return {
    allowed: true,
    executionIntentId: requireNonEmptyText(input.intent.id, "intent.id"),
    providerCode,
    brokerConnectionId: requireNonEmptyText(
      input.intent.brokerConnectionId,
      "intent.brokerConnectionId"
    ),
    opportunityVersionId: requireNonEmptyText(
      input.intent.opportunityVersionId,
      "intent.opportunityVersionId"
    ),
    evaluatedAt,
    controlReferences: evaluatedControls.map(
      (control) => control.controlReference
    )
  };
}

export type LiveExecutionControlPermit = Extract<
  ExecutionControlEvaluation,
  { readonly allowed: true }
>;

export function requireExecutionControlsForLiveSubmission(
  input: ExecutionControlEvaluationInput
): LiveExecutionControlPermit {
  if (input.intent.status !== "submitting") {
    throw new TypeError(
      `Live submission control enforcement requires intent status=submitting, received ${input.intent.status}.`
    );
  }

  const evaluation = evaluateExecutionControls(input);
  if (!evaluation.allowed) {
    throw new LiveExecutionDisabledError(evaluation.blockingControls);
  }
  return evaluation;
}
