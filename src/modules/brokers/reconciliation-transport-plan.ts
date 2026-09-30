import type { ExecutionSubmissionReconciliationContext } from "../../domain/execution-submission";
import { requireProviderCorrelationReference } from "../../domain/provider-correlation";
import { requireNonEmptyText } from "../../domain/validation";
import type { BrokerProviderCode } from "./provider-policy";
import type {
  ProviderCredentialBinding,
  ProviderSubmissionAuthKind
} from "./submission-transport-plan";

export type ProviderReconciliationLookupStrategy =
  | "provider_order_id"
  | "provider_correlation_reference"
  | "daily_orderbook_exact_tag_scan";

export interface ProviderReconciliationTransportPlan {
  readonly reconciliationPlanReference: string;
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly brokerConnectionId: string;
  readonly idempotencyReference: string;
  readonly providerCode: BrokerProviderCode;
  readonly providerCorrelationReference: string;
  readonly providerOrderId?: string;
  readonly policyReference: string;
  readonly origin: string;
  readonly method: "GET";
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly nonSecretHeaders: Readonly<Record<string, string>>;
  readonly authBinding: {
    readonly kind: ProviderSubmissionAuthKind;
    readonly credentialBundleReference: string;
  };
  readonly lookupStrategy: ProviderReconciliationLookupStrategy;
  readonly requiresExactCorrelationFilter: boolean;
  readonly automaticResubmissionAllowed: false;
  readonly retryDisposition: "reconcile_before_resubmit";
}

interface ProviderReconciliationPolicy {
  readonly providerCode: BrokerProviderCode;
  readonly policyReference: string;
  readonly origin: string;
  readonly authKind: ProviderSubmissionAuthKind;
  readonly nonSecretHeaders: Readonly<Record<string, string>>;
  readonly sourceReviewedAt: string;
}

const policies: Readonly<Record<BrokerProviderCode, ProviderReconciliationPolicy>> =
  Object.freeze({
    upstox: Object.freeze({
      providerCode: "upstox",
      policyReference: "broker-reconciliation-transport:upstox:2026-09-30",
      origin: "https://api.upstox.com",
      authKind: "upstox_bearer_session",
      nonSecretHeaders: Object.freeze({
        Accept: "application/json"
      }),
      sourceReviewedAt: "2026-09-30"
    }),
    zerodha_kite: Object.freeze({
      providerCode: "zerodha_kite",
      policyReference: "broker-reconciliation-transport:zerodha_kite:2026-09-30",
      origin: "https://api.kite.trade",
      authKind: "zerodha_kite_session",
      nonSecretHeaders: Object.freeze({
        "X-Kite-Version": "3"
      }),
      sourceReviewedAt: "2026-09-30"
    }),
    dhanhq_partner: Object.freeze({
      providerCode: "dhanhq_partner",
      policyReference: "broker-reconciliation-transport:dhanhq_partner:2026-09-30",
      origin: "https://api.dhan.co",
      authKind: "dhan_session",
      nonSecretHeaders: Object.freeze({}),
      sourceReviewedAt: "2026-09-30"
    })
  });

function requireBrokerProviderCode(value: string): BrokerProviderCode {
  if (
    value !== "upstox" &&
    value !== "zerodha_kite" &&
    value !== "dhanhq_partner"
  ) {
    throw new TypeError(
      "reconciliation.providerCode is not a supported broker provider."
    );
  }
  return value;
}

function derivePlanReference(input: {
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly brokerConnectionId: string;
  readonly providerCode: BrokerProviderCode;
  readonly providerCorrelationReference: string;
  readonly providerOrderId?: string;
  readonly policyReference: string;
}): string {
  return [
    "nivedge-provider-reconciliation-v1",
    input.executionIntentId,
    input.submissionAttemptId,
    input.brokerConnectionId,
    input.providerCode,
    input.providerCorrelationReference,
    input.providerOrderId ?? "correlation",
    input.policyReference
  ]
    .map((value) => encodeURIComponent(value))
    .join(":");
}

function assertCredentialBinding(
  request: ExecutionSubmissionReconciliationContext,
  binding: ProviderCredentialBinding,
  providerCode: BrokerProviderCode
): string {
  if (binding.providerCode !== providerCode) {
    throw new TypeError(
      "Credential binding provider does not match reconciliation.providerCode."
    );
  }

  if (
    requireNonEmptyText(
      binding.brokerConnectionId,
      "credentialBinding.brokerConnectionId"
    ) !==
    requireNonEmptyText(
      request.brokerConnectionId,
      "reconciliation.brokerConnectionId"
    )
  ) {
    throw new TypeError(
      "Credential binding does not match reconciliation.brokerConnectionId."
    );
  }

  return requireNonEmptyText(
    binding.credentialBundleReference,
    "credentialBinding.credentialBundleReference"
  );
}

function createLookup(input: {
  readonly providerCode: BrokerProviderCode;
  readonly providerCorrelationReference: string;
  readonly providerOrderId?: string;
}): {
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly lookupStrategy: ProviderReconciliationLookupStrategy;
  readonly requiresExactCorrelationFilter: boolean;
} {
  const providerOrderId =
    input.providerOrderId === undefined
      ? undefined
      : requireNonEmptyText(input.providerOrderId, "providerOrderId");

  switch (input.providerCode) {
    case "upstox":
      return providerOrderId === undefined
        ? {
            path: "/v2/order/history",
            query: Object.freeze({
              tag: input.providerCorrelationReference
            }),
            lookupStrategy: "provider_correlation_reference",
            requiresExactCorrelationFilter: true
          }
        : {
            path: "/v2/order/details",
            query: Object.freeze({ order_id: providerOrderId }),
            lookupStrategy: "provider_order_id",
            requiresExactCorrelationFilter: false
          };

    case "zerodha_kite":
      return providerOrderId === undefined
        ? {
            path: "/orders",
            query: Object.freeze({}),
            lookupStrategy: "daily_orderbook_exact_tag_scan",
            requiresExactCorrelationFilter: true
          }
        : {
            path: `/orders/${encodeURIComponent(providerOrderId)}`,
            query: Object.freeze({}),
            lookupStrategy: "provider_order_id",
            requiresExactCorrelationFilter: false
          };

    case "dhanhq_partner":
      return providerOrderId === undefined
        ? {
            path: `/v2/orders/external/${encodeURIComponent(
              input.providerCorrelationReference
            )}`,
            query: Object.freeze({}),
            lookupStrategy: "provider_correlation_reference",
            requiresExactCorrelationFilter: false
          }
        : {
            path: `/v2/orders/${encodeURIComponent(providerOrderId)}`,
            query: Object.freeze({}),
            lookupStrategy: "provider_order_id",
            requiresExactCorrelationFilter: false
          };
  }
}

/**
 * Produces a reviewed, non-executable reconciliation lookup plan.
 *
 * When provider order identity is known, lookup is direct. When it was lost
 * with an ambiguous submission response, Nivedge uses the correlation identity
 * stamped on the original order. Zerodha has no documented tag-specific lookup,
 * so its fallback is the daily order book plus an exact local tag filter.
 *
 * This planner never performs HTTP and never authorizes resubmission.
 */
export function createProviderReconciliationTransportPlan(input: {
  readonly reconciliation: ExecutionSubmissionReconciliationContext;
  readonly credentialBinding: ProviderCredentialBinding;
}): ProviderReconciliationTransportPlan {
  const providerCode = requireBrokerProviderCode(
    requireNonEmptyText(
      input.reconciliation.providerCode,
      "reconciliation.providerCode"
    )
  );
  const correlationReference = requireProviderCorrelationReference(
    input.reconciliation.providerCorrelationReference
  );
  const credentialBundleReference = assertCredentialBinding(
    input.reconciliation,
    input.credentialBinding,
    providerCode
  );
  const policy = policies[providerCode];
  const lookup = createLookup({
    providerCode,
    providerCorrelationReference: correlationReference,
    providerOrderId: input.reconciliation.providerOrderId
  });

  const executionIntentId = requireNonEmptyText(
    input.reconciliation.executionIntentId,
    "reconciliation.executionIntentId"
  );
  const submissionAttemptId = requireNonEmptyText(
    input.reconciliation.submissionAttemptId,
    "reconciliation.submissionAttemptId"
  );
  const brokerConnectionId = requireNonEmptyText(
    input.reconciliation.brokerConnectionId,
    "reconciliation.brokerConnectionId"
  );
  const idempotencyReference = requireNonEmptyText(
    input.reconciliation.idempotencyReference,
    "reconciliation.idempotencyReference"
  );

  return {
    reconciliationPlanReference: derivePlanReference({
      executionIntentId,
      submissionAttemptId,
      brokerConnectionId,
      providerCode,
      providerCorrelationReference: correlationReference,
      providerOrderId: input.reconciliation.providerOrderId,
      policyReference: policy.policyReference
    }),
    executionIntentId,
    submissionAttemptId,
    brokerConnectionId,
    idempotencyReference,
    providerCode,
    providerCorrelationReference: correlationReference,
    ...(input.reconciliation.providerOrderId === undefined
      ? {}
      : {
          providerOrderId: requireNonEmptyText(
            input.reconciliation.providerOrderId,
            "reconciliation.providerOrderId"
          )
        }),
    policyReference: policy.policyReference,
    origin: policy.origin,
    method: "GET",
    path: lookup.path,
    query: lookup.query,
    nonSecretHeaders: { ...policy.nonSecretHeaders },
    authBinding: {
      kind: policy.authKind,
      credentialBundleReference
    },
    lookupStrategy: lookup.lookupStrategy,
    requiresExactCorrelationFilter: lookup.requiresExactCorrelationFilter,
    automaticResubmissionAllowed: false,
    retryDisposition: "reconcile_before_resubmit"
  };
}

export function getProviderReconciliationPolicy(
  providerCode: BrokerProviderCode
): ProviderReconciliationPolicy {
  return policies[providerCode];
}
