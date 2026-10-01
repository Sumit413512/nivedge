import type { ExecutionSubmissionReconciliationContext } from "../../domain/execution-submission";
import { requireProviderCorrelationReference } from "../../domain/provider-correlation";
import { requireNonEmptyText } from "../../domain/validation";
import type { ProviderCredentialBinding } from "./submission-transport-plan";
import type { ProviderCallbackReconciliationTrigger } from "./reconciliation-trigger-normalizer";
import {
  createProviderReconciliationTransportPlan,
  type ProviderReconciliationTransportPlan
} from "./reconciliation-transport-plan";

export type ProviderCallbackReconciliationPlanDisposition =
  | {
      readonly disposition: "plan";
      readonly triggerReference: string;
      readonly callbackProviderStatus?: string;
      readonly callbackAuthenticityDisposition:
        ProviderCallbackReconciliationTrigger["authenticityDisposition"];
      readonly providerOrderIdSource:
        | "durable_submission_evidence"
        | "correlation_bound_callback_candidate";
      readonly plan: ProviderReconciliationTransportPlan;
    }
  | {
      readonly disposition: "defer";
      readonly triggerReference: string;
      readonly reason:
        | "provider_mismatch"
        | "provider_order_id_mismatch"
        | "provider_correlation_mismatch"
        | "insufficient_callback_binding";
    };

function requireCallbackSafetyInvariants(
  trigger: ProviderCallbackReconciliationTrigger
): void {
  if (
    trigger.source !== "provider_callback" ||
    trigger.requiresLocalSubmissionBinding !== true ||
    trigger.requiresAuthoritativeReconciliation !== true ||
    trigger.authoritativeExecutionEvidence !== false ||
    trigger.automaticResubmissionAllowed !== false
  ) {
    throw new TypeError(
      "Provider callback trigger does not preserve reconciliation-only safety invariants."
    );
  }

  requireNonEmptyText(trigger.triggerReference, "trigger.triggerReference");
  requireNonEmptyText(trigger.payloadFingerprint, "trigger.payloadFingerprint");
  requireNonEmptyText(trigger.providerOrderId, "trigger.providerOrderId");
}

function optionalCanonicalCorrelation(
  value: string | undefined
): string | undefined {
  return value === undefined
    ? undefined
    : requireProviderCorrelationReference(value);
}

/**
 * Converts a normalized provider callback trigger plus an already-resolved
 * durable local submission binding into a non-executable reconciliation plan.
 *
 * The callback is never execution truth and never authorizes resubmission.
 * It may only contribute a candidate provider order ID when its canonical
 * Nivedge correlation reference exactly matches the durable submission
 * correlation. Otherwise the function defers instead of guessing.
 */
export function createProviderCallbackReconciliationPlan(input: {
  readonly trigger: ProviderCallbackReconciliationTrigger;
  readonly reconciliation: ExecutionSubmissionReconciliationContext;
  readonly credentialBinding: ProviderCredentialBinding;
}): ProviderCallbackReconciliationPlanDisposition {
  requireCallbackSafetyInvariants(input.trigger);

  const triggerReference = requireNonEmptyText(
    input.trigger.triggerReference,
    "trigger.triggerReference"
  );
  const reconciliationProviderCode = requireNonEmptyText(
    input.reconciliation.providerCode,
    "reconciliation.providerCode"
  );

  if (input.trigger.providerCode !== reconciliationProviderCode) {
    return {
      disposition: "defer",
      triggerReference,
      reason: "provider_mismatch"
    };
  }

  const durableCorrelation = requireProviderCorrelationReference(
    input.reconciliation.providerCorrelationReference
  );
  const callbackCorrelation = optionalCanonicalCorrelation(
    input.trigger.providerCorrelationReference
  );
  const durableProviderOrderId =
    input.reconciliation.providerOrderId === undefined
      ? undefined
      : requireNonEmptyText(
          input.reconciliation.providerOrderId,
          "reconciliation.providerOrderId"
        );
  const callbackProviderOrderId = requireNonEmptyText(
    input.trigger.providerOrderId,
    "trigger.providerOrderId"
  );

  if (
    callbackCorrelation !== undefined &&
    callbackCorrelation !== durableCorrelation
  ) {
    return {
      disposition: "defer",
      triggerReference,
      reason: "provider_correlation_mismatch"
    };
  }

  if (
    durableProviderOrderId !== undefined &&
    callbackProviderOrderId !== durableProviderOrderId
  ) {
    return {
      disposition: "defer",
      triggerReference,
      reason: "provider_order_id_mismatch"
    };
  }

  let reconciliation: ExecutionSubmissionReconciliationContext;
  let providerOrderIdSource:
    | "durable_submission_evidence"
    | "correlation_bound_callback_candidate";

  if (durableProviderOrderId !== undefined) {
    reconciliation = input.reconciliation;
    providerOrderIdSource = "durable_submission_evidence";
  } else {
    if (callbackCorrelation !== durableCorrelation) {
      return {
        disposition: "defer",
        triggerReference,
        reason: "insufficient_callback_binding"
      };
    }

    reconciliation = {
      ...input.reconciliation,
      providerOrderId: callbackProviderOrderId
    };
    providerOrderIdSource = "correlation_bound_callback_candidate";
  }

  const plan = createProviderReconciliationTransportPlan({
    reconciliation,
    credentialBinding: input.credentialBinding
  });

  return {
    disposition: "plan",
    triggerReference,
    ...(input.trigger.providerStatus === undefined
      ? {}
      : {
          callbackProviderStatus: requireNonEmptyText(
            input.trigger.providerStatus,
            "trigger.providerStatus"
          )
        }),
    callbackAuthenticityDisposition: input.trigger.authenticityDisposition,
    providerOrderIdSource,
    plan
  };
}
