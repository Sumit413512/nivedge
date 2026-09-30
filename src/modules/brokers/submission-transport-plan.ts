import { requireNonEmptyText } from "../../domain/validation";
import type { ExecutionSubmissionCommand } from "../../domain/execution-submission";
import {
  encodeProviderOrderRequest,
  type EncodedProviderOrderRequest,
  type ProviderOrderEncodingContext
} from "./order-encoder";
import type { BrokerProviderCode } from "./provider-policy";

export const providerSubmissionAuthKinds = [
  "upstox_bearer_session",
  "zerodha_kite_session",
  "dhan_session"
] as const;

export type ProviderSubmissionAuthKind =
  (typeof providerSubmissionAuthKinds)[number];

export interface ProviderSubmissionTransportPolicy {
  readonly providerCode: BrokerProviderCode;
  readonly policyReference: string;
  readonly origin: string;
  readonly expectedPath: EncodedProviderOrderRequest["path"];
  readonly expectedContentType: EncodedProviderOrderRequest["contentType"];
  readonly authKind: ProviderSubmissionAuthKind;
  readonly nonSecretHeaders: Readonly<Record<string, string>>;
  readonly sourceReviewedAt: string;
}

export interface ProviderCredentialBinding {
  readonly providerCode: BrokerProviderCode;
  readonly brokerConnectionId: string;
  /**
   * Opaque server-side reference to the provider credential material.
   * The actual secret/token must never be carried in this plan.
   */
  readonly credentialBundleReference: string;
}

export interface ProviderSubmissionTransportPlan {
  readonly transportPlanReference: string;
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly brokerConnectionId: string;
  readonly idempotencyReference: string;
  readonly providerCode: BrokerProviderCode;
  readonly transportPolicyReference: string;
  readonly origin: string;
  readonly method: "POST";
  readonly path: EncodedProviderOrderRequest["path"];
  readonly contentType: EncodedProviderOrderRequest["contentType"];
  readonly nonSecretHeaders: Readonly<Record<string, string>>;
  readonly authBinding: {
    readonly kind: ProviderSubmissionAuthKind;
    readonly credentialBundleReference: string;
  };
  readonly request: EncodedProviderOrderRequest;
  readonly automaticRetryAllowed: false;
  readonly retryDisposition: "reconcile_before_resubmit";
}

const providerSubmissionTransportPolicies: Readonly<
  Record<BrokerProviderCode, ProviderSubmissionTransportPolicy>
> = Object.freeze({
  upstox: Object.freeze({
    providerCode: "upstox",
    policyReference: "broker-submission-transport:upstox:2026-09-30",
    origin: "https://api-hft.upstox.com",
    expectedPath: "/v3/order/place",
    expectedContentType: "application/json",
    authKind: "upstox_bearer_session",
    nonSecretHeaders: Object.freeze({
      Accept: "application/json"
    }),
    sourceReviewedAt: "2026-09-30"
  }),
  zerodha_kite: Object.freeze({
    providerCode: "zerodha_kite",
    policyReference: "broker-submission-transport:zerodha_kite:2026-09-30",
    origin: "https://api.kite.trade",
    expectedPath: "/orders/regular",
    expectedContentType: "application/x-www-form-urlencoded",
    authKind: "zerodha_kite_session",
    nonSecretHeaders: Object.freeze({
      "X-Kite-Version": "3"
    }),
    sourceReviewedAt: "2026-09-30"
  }),
  dhanhq_partner: Object.freeze({
    providerCode: "dhanhq_partner",
    policyReference: "broker-submission-transport:dhanhq_partner:2026-09-30",
    origin: "https://api.dhan.co",
    expectedPath: "/v2/orders",
    expectedContentType: "application/json",
    authKind: "dhan_session",
    nonSecretHeaders: Object.freeze({}),
    sourceReviewedAt: "2026-09-30"
  })
});

export function getProviderSubmissionTransportPolicy(
  providerCode: BrokerProviderCode
): ProviderSubmissionTransportPolicy {
  return providerSubmissionTransportPolicies[providerCode];
}

function requireBrokerProviderCode(value: string): BrokerProviderCode {
  if (
    value !== "upstox" &&
    value !== "zerodha_kite" &&
    value !== "dhanhq_partner"
  ) {
    throw new TypeError("command.providerCode is not a supported broker provider.");
  }
  return value;
}

function deriveTransportPlanReference(input: {
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly brokerConnectionId: string;
  readonly providerCode: BrokerProviderCode;
  readonly idempotencyReference: string;
  readonly policyReference: string;
}): string {
  return [
    "nivedge-provider-transport-v1",
    input.executionIntentId,
    input.submissionAttemptId,
    input.brokerConnectionId,
    input.providerCode,
    input.idempotencyReference,
    input.policyReference
  ]
    .map((value) => encodeURIComponent(value))
    .join(":");
}

function assertRequestMatchesPolicy(
  request: EncodedProviderOrderRequest,
  policy: ProviderSubmissionTransportPolicy
): void {
  if (
    request.providerCode !== policy.providerCode ||
    request.method !== "POST" ||
    request.path !== policy.expectedPath ||
    request.contentType !== policy.expectedContentType
  ) {
    throw new TypeError(
      "Encoded provider request does not match the reviewed submission transport policy."
    );
  }
}

function assertNoSecretLikeHeaders(
  headers: Readonly<Record<string, string>>
): void {
  const forbiddenHeaderNames = [
    "authorization",
    "access-token",
    "x-api-key",
    "api-key"
  ];

  for (const [name, value] of Object.entries(headers)) {
    const normalizedName = requireNonEmptyText(
      name,
      "transportPolicy.nonSecretHeaders name"
    ).toLowerCase();
    requireNonEmptyText(
      value,
      `transportPolicy.nonSecretHeaders.${name}`
    );

    if (forbiddenHeaderNames.includes(normalizedName)) {
      throw new TypeError(
        "Submission transport plan must not carry provider credential headers."
      );
    }
  }
}

/**
 * Builds a server-only, non-executable transport plan from an already
 * safety-authorized command. The plan defines the reviewed provider origin,
 * path, non-secret headers and opaque credential binding, but performs no
 * network call and never carries provider secrets.
 *
 * Local idempotency is evidence for reconciliation; it is not interpreted as
 * provider-side retry permission. Automatic resubmission remains forbidden.
 */
export function createProviderSubmissionTransportPlan(input: {
  readonly command: ExecutionSubmissionCommand;
  readonly encodingContext: ProviderOrderEncodingContext;
  readonly credentialBinding: ProviderCredentialBinding;
}): ProviderSubmissionTransportPlan {
  const providerCode = requireBrokerProviderCode(
    requireNonEmptyText(input.command.providerCode, "command.providerCode")
  );
  const brokerConnectionId = requireNonEmptyText(
    input.command.brokerConnectionId,
    "command.brokerConnectionId"
  );

  if (input.encodingContext.providerCode !== providerCode) {
    throw new TypeError(
      "Provider order encoding context does not match command.providerCode."
    );
  }

  if (input.credentialBinding.providerCode !== providerCode) {
    throw new TypeError(
      "Credential binding provider does not match command.providerCode."
    );
  }

  if (
    requireNonEmptyText(
      input.credentialBinding.brokerConnectionId,
      "credentialBinding.brokerConnectionId"
    ) !== brokerConnectionId
  ) {
    throw new TypeError(
      "Credential binding does not match command.brokerConnectionId."
    );
  }

  const credentialBundleReference = requireNonEmptyText(
    input.credentialBinding.credentialBundleReference,
    "credentialBinding.credentialBundleReference"
  );
  const policy = providerSubmissionTransportPolicies[providerCode];
  const request = encodeProviderOrderRequest(
    input.command,
    input.encodingContext
  );

  assertRequestMatchesPolicy(request, policy);
  assertNoSecretLikeHeaders(policy.nonSecretHeaders);

  const executionIntentId = requireNonEmptyText(
    input.command.executionIntentId,
    "command.executionIntentId"
  );
  const submissionAttemptId = requireNonEmptyText(
    input.command.submissionAttemptId,
    "command.submissionAttemptId"
  );
  const idempotencyReference = requireNonEmptyText(
    input.command.idempotencyReference,
    "command.idempotencyReference"
  );

  return {
    transportPlanReference: deriveTransportPlanReference({
      executionIntentId,
      submissionAttemptId,
      brokerConnectionId,
      providerCode,
      idempotencyReference,
      policyReference: policy.policyReference
    }),
    executionIntentId,
    submissionAttemptId,
    brokerConnectionId,
    idempotencyReference,
    providerCode,
    transportPolicyReference: policy.policyReference,
    origin: policy.origin,
    method: request.method,
    path: request.path,
    contentType: request.contentType,
    nonSecretHeaders: { ...policy.nonSecretHeaders },
    authBinding: {
      kind: policy.authKind,
      credentialBundleReference
    },
    request,
    automaticRetryAllowed: false,
    retryDisposition: "reconcile_before_resubmit"
  };
}
