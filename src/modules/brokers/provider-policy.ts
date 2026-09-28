import type { ProviderExecutionRequirements } from "../../domain/provider-execution-readiness";

export const brokerProviderCodes = ["upstox", "zerodha_kite", "dhanhq_partner"] as const;
export type BrokerProviderCode = (typeof brokerProviderCodes)[number];

export type BrokerAuthorizationModel =
  | "oauth2_authorization_code"
  | "broker_hosted_request_token_exchange"
  | "partner_consent_redirect";

export interface BrokerProviderPolicy {
  code: BrokerProviderCode;
  displayName: string;
  authorizationModel: BrokerAuthorizationModel;
  brokerHostsCredentialEntry: true;
  serverSecretRequired: true;
  staticIpRequiredForOrderMutation: boolean;
  sandboxOrderLifecycle: boolean;
  verifiedWebhookChecksum: boolean;
  correlationOrderLookup: boolean;
  sourceReviewedAt: string;
}

/**
 * Current provider constraints reviewed from official broker documentation.
 * This catalog describes integration constraints, not partnership approval and
 * not a claim that Nivedge currently has production credentials for any broker.
 */
export const brokerProviderPolicies: Readonly<Record<BrokerProviderCode, BrokerProviderPolicy>> = {
  upstox: {
    code: "upstox",
    displayName: "Upstox",
    authorizationModel: "oauth2_authorization_code",
    brokerHostsCredentialEntry: true,
    serverSecretRequired: true,
    staticIpRequiredForOrderMutation: true,
    sandboxOrderLifecycle: true,
    verifiedWebhookChecksum: false,
    correlationOrderLookup: false,
    sourceReviewedAt: "2026-09-28"
  },
  zerodha_kite: {
    code: "zerodha_kite",
    displayName: "Zerodha Kite Connect",
    authorizationModel: "broker_hosted_request_token_exchange",
    brokerHostsCredentialEntry: true,
    serverSecretRequired: true,
    staticIpRequiredForOrderMutation: true,
    sandboxOrderLifecycle: false,
    verifiedWebhookChecksum: true,
    correlationOrderLookup: false,
    sourceReviewedAt: "2026-09-28"
  },
  dhanhq_partner: {
    code: "dhanhq_partner",
    displayName: "DhanHQ Partner",
    authorizationModel: "partner_consent_redirect",
    brokerHostsCredentialEntry: true,
    serverSecretRequired: true,
    staticIpRequiredForOrderMutation: true,
    sandboxOrderLifecycle: false,
    verifiedWebhookChecksum: false,
    correlationOrderLookup: true,
    sourceReviewedAt: "2026-09-28"
  }
};


export function getProviderExecutionRequirements(
  code: BrokerProviderCode
): ProviderExecutionRequirements {
  const policy = brokerProviderPolicies[code];
  return {
    providerCode: policy.code,
    policyReference: `broker-provider-policy:${policy.code}:${policy.sourceReviewedAt}`,
    serverCredentialRequired: policy.serverSecretRequired,
    staticIpRequiredForOrderMutation:
      policy.staticIpRequiredForOrderMutation
  };
}
