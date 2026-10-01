import type { ExecutionIntent } from "../../domain/execution";
import {
  applyExecutionSubmissionReconciliationOutcome,
  createExecutionSubmissionReconciliationContext,
  type ExecutionSubmissionAttempt,
  type ExecutionSubmissionOutcomeResult,
  type ExecutionSubmissionReconciliationContext,
  type ExecutionSubmissionReconciliationOutcome
} from "../../domain/execution-submission";
import { requireNonEmptyText } from "../../domain/validation";
import {
  createProviderCallbackReconciliationPlan,
  type ProviderCallbackReconciliationPlanDisposition
} from "./callback-reconciliation-plan";
import {
  normalizeProviderReconciliationObservation,
  type ProviderReconciliationObservation
} from "./reconciliation-normalizer";
import type { ProviderCallbackReconciliationTrigger } from "./reconciliation-trigger-normalizer";
import {
  createProviderReconciliationTransportPlan,
  type ProviderReconciliationTransportPlan
} from "./reconciliation-transport-plan";
import type { ProviderCredentialBinding } from "./submission-transport-plan";

export type ProviderReconciliationCycleSource =
  | "server_requested"
  | "provider_callback";

export interface PreparedProviderReconciliationCycle {
  readonly cycleReference: string;
  readonly source: ProviderReconciliationCycleSource;
  readonly reconciliation: ExecutionSubmissionReconciliationContext;
  readonly plan: ProviderReconciliationTransportPlan;
  readonly callbackTrigger?: ProviderCallbackReconciliationTrigger;
  readonly callbackProviderStatus?: string;
  readonly callbackAuthenticityDisposition?: ProviderCallbackReconciliationTrigger["authenticityDisposition"];
  readonly providerOrderIdSource?:
    | "durable_submission_evidence"
    | "correlation_bound_callback_candidate";
  readonly authoritativeExecutionEvidence: false;
  readonly automaticResubmissionAllowed: false;
}

export type ProviderReconciliationCyclePreparation =
  | {
      readonly disposition: "prepared";
      readonly cycle: PreparedProviderReconciliationCycle;
    }
  | {
      readonly disposition: "defer";
      readonly source: "provider_callback";
      readonly triggerReference: string;
      readonly reason: Extract<
        ProviderCallbackReconciliationPlanDisposition,
        { readonly disposition: "defer" }
      >["reason"];
    };

export interface ProviderReconciliationCycleApplication {
  readonly cycle: PreparedProviderReconciliationCycle;
  readonly outcome: ExecutionSubmissionReconciliationOutcome;
  readonly result: ExecutionSubmissionOutcomeResult;
}

function deriveCycleReference(input: {
  readonly source: ProviderReconciliationCycleSource;
  readonly reconciliationPlanReference: string;
  readonly triggerReference?: string;
}): string {
  return [
    "nivedge-reconciliation-cycle-v1",
    input.source,
    input.reconciliationPlanReference,
    input.triggerReference ?? "server"
  ]
    .map((value) => encodeURIComponent(value))
    .join(":");
}

function reconciliationFromCallbackPlan(
  durableReconciliation: ExecutionSubmissionReconciliationContext,
  callbackPlan: Extract<
    ProviderCallbackReconciliationPlanDisposition,
    { readonly disposition: "plan" }
  >
): ExecutionSubmissionReconciliationContext {
  if (
    callbackPlan.providerOrderIdSource ===
    "correlation_bound_callback_candidate"
  ) {
    const candidateProviderOrderId = callbackPlan.plan.providerOrderId;

    if (candidateProviderOrderId === undefined) {
      throw new TypeError(
        "Correlation-bound callback reconciliation plan must retain its candidate provider order ID."
      );
    }

    return {
      ...durableReconciliation,
      providerOrderId: requireNonEmptyText(
        candidateProviderOrderId,
        "callbackPlan.plan.providerOrderId"
      )
    };
  }

  return durableReconciliation;
}

function createPreparedCycle(input: {
  readonly source: ProviderReconciliationCycleSource;
  readonly reconciliation: ExecutionSubmissionReconciliationContext;
  readonly plan: ProviderReconciliationTransportPlan;
  readonly callbackTrigger?: ProviderCallbackReconciliationTrigger;
  readonly callbackProviderStatus?: string;
  readonly callbackAuthenticityDisposition?: ProviderCallbackReconciliationTrigger["authenticityDisposition"];
  readonly providerOrderIdSource?:
    | "durable_submission_evidence"
    | "correlation_bound_callback_candidate";
}): PreparedProviderReconciliationCycle {
  const triggerReference =
    input.callbackTrigger === undefined
      ? undefined
      : requireNonEmptyText(
          input.callbackTrigger.triggerReference,
          "callbackTrigger.triggerReference"
        );

  return {
    cycleReference: deriveCycleReference({
      source: input.source,
      reconciliationPlanReference: requireNonEmptyText(
        input.plan.reconciliationPlanReference,
        "plan.reconciliationPlanReference"
      ),
      ...(triggerReference === undefined ? {} : { triggerReference })
    }),
    source: input.source,
    reconciliation: input.reconciliation,
    plan: input.plan,
    ...(input.callbackTrigger === undefined
      ? {}
      : { callbackTrigger: input.callbackTrigger }),
    ...(input.callbackProviderStatus === undefined
      ? {}
      : {
          callbackProviderStatus: requireNonEmptyText(
            input.callbackProviderStatus,
            "callbackProviderStatus"
          )
        }),
    ...(input.callbackAuthenticityDisposition === undefined
      ? {}
      : {
          callbackAuthenticityDisposition:
            input.callbackAuthenticityDisposition
        }),
    ...(input.providerOrderIdSource === undefined
      ? {}
      : { providerOrderIdSource: input.providerOrderIdSource }),
    authoritativeExecutionEvidence: false,
    automaticResubmissionAllowed: false
  };
}

function requireCycleSafetyInvariants(
  cycle: PreparedProviderReconciliationCycle
): void {
  if (
    cycle.authoritativeExecutionEvidence !== false ||
    cycle.automaticResubmissionAllowed !== false
  ) {
    throw new TypeError(
      "Prepared reconciliation cycle does not preserve reconciliation-only safety invariants."
    );
  }

  requireNonEmptyText(cycle.cycleReference, "cycle.cycleReference");
}

function assertPreparedCycleMatchesExpected(
  supplied: PreparedProviderReconciliationCycle,
  expected: PreparedProviderReconciliationCycle
): void {
  requireCycleSafetyInvariants(supplied);

  if (
    supplied.cycleReference !== expected.cycleReference ||
    supplied.source !== expected.source ||
    supplied.plan.reconciliationPlanReference !==
      expected.plan.reconciliationPlanReference ||
    supplied.plan.authBinding.kind !== expected.plan.authBinding.kind ||
    supplied.plan.authBinding.credentialBundleReference !==
      expected.plan.authBinding.credentialBundleReference
  ) {
    throw new TypeError(
      "Prepared reconciliation cycle does not match the current durable reconciliation state."
    );
  }
}

/**
 * Prepares one non-executable reconciliation cycle from current durable state.
 *
 * With no callback trigger, the cycle is server-requested and uses only the
 * durable submission identity. With a callback trigger, the existing
 * callback-binding policy decides whether the callback can safely narrow the
 * lookup. Callback status remains non-authoritative context only.
 *
 * This function performs no HTTP, reads no provider secret, mutates no
 * persistence and never authorizes automatic resubmission.
 */
export function prepareProviderReconciliationCycle(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly credentialBinding: ProviderCredentialBinding;
  readonly callbackTrigger?: ProviderCallbackReconciliationTrigger;
}): ProviderReconciliationCyclePreparation {
  const durableReconciliation =
    createExecutionSubmissionReconciliationContext(
      input.intent,
      input.attempt
    );

  if (input.callbackTrigger === undefined) {
    const plan = createProviderReconciliationTransportPlan({
      reconciliation: durableReconciliation,
      credentialBinding: input.credentialBinding
    });

    return {
      disposition: "prepared",
      cycle: createPreparedCycle({
        source: "server_requested",
        reconciliation: durableReconciliation,
        plan
      })
    };
  }

  const callbackPlan = createProviderCallbackReconciliationPlan({
    trigger: input.callbackTrigger,
    reconciliation: durableReconciliation,
    credentialBinding: input.credentialBinding
  });

  if (callbackPlan.disposition === "defer") {
    return {
      disposition: "defer",
      source: "provider_callback",
      triggerReference: callbackPlan.triggerReference,
      reason: callbackPlan.reason
    };
  }

  const reconciliation = reconciliationFromCallbackPlan(
    durableReconciliation,
    callbackPlan
  );

  return {
    disposition: "prepared",
    cycle: createPreparedCycle({
      source: "provider_callback",
      reconciliation,
      plan: callbackPlan.plan,
      callbackTrigger: input.callbackTrigger,
      ...(callbackPlan.callbackProviderStatus === undefined
        ? {}
        : {
            callbackProviderStatus: callbackPlan.callbackProviderStatus
          }),
      callbackAuthenticityDisposition:
        callbackPlan.callbackAuthenticityDisposition,
      providerOrderIdSource: callbackPlan.providerOrderIdSource
    })
  };
}

/**
 * Applies a provider reconciliation observation only after re-deriving the
 * expected cycle from the current durable state.
 *
 * The supplied cycle is not trusted as authority. Its plan/callback binding is
 * rebuilt from the current intent + submission attempt + opaque credential
 * binding. The raw provider observation is then normalized and only the
 * domain-owned outcome is allowed to mutate the returned in-memory state.
 *
 * Provider timestamps are not consulted here. Monotonicity is enforced by the
 * domain's checkedAt reconciliation rules.
 */
export function applyProviderReconciliationCycleObservation(input: {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
  readonly credentialBinding: ProviderCredentialBinding;
  readonly cycle: PreparedProviderReconciliationCycle;
  readonly observation: ProviderReconciliationObservation;
}): ProviderReconciliationCycleApplication {
  requireCycleSafetyInvariants(input.cycle);

  const expectedPreparation = prepareProviderReconciliationCycle({
    intent: input.intent,
    attempt: input.attempt,
    credentialBinding: input.credentialBinding,
    ...(input.cycle.source === "provider_callback"
      ? {
          callbackTrigger: input.cycle.callbackTrigger
        }
      : {})
  });

  if (expectedPreparation.disposition !== "prepared") {
    throw new TypeError(
      "Prepared reconciliation cycle is no longer valid for the current durable reconciliation state."
    );
  }

  const expectedCycle = expectedPreparation.cycle;
  assertPreparedCycleMatchesExpected(input.cycle, expectedCycle);

  const outcome = normalizeProviderReconciliationObservation({
    reconciliation: expectedCycle.reconciliation,
    observation: input.observation
  });

  const result = applyExecutionSubmissionReconciliationOutcome(
    input.intent,
    input.attempt,
    outcome
  );

  return {
    cycle: expectedCycle,
    outcome,
    result
  };
}
