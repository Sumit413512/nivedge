import type { ProviderExecutionRequirements } from "../../domain/provider-execution-readiness";
import type { ProviderOrderCompatibilityPolicy } from "../../domain/provider-order-compatibility";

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
    sourceReviewedAt: "2026-09-29"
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
    sourceReviewedAt: "2026-09-29"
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
    sourceReviewedAt: "2026-09-29"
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


const liveEnabledPricedOrderTypes = ["limit", "stop_limit"] as const;

export function getProviderOrderCompatibilityPolicy(
  code: BrokerProviderCode
): ProviderOrderCompatibilityPolicy {
  const policyReference =
    `broker-order-compatibility:${code}:${brokerProviderPolicies[code].sourceReviewedAt}`;

  switch (code) {
    case "upstox":
      return {
        providerCode: code,
        policyReference,
        providerInstrumentReferenceRequired: true,
        providerMarketCodeRequired: false,
        marketCodes: {},
        orderTypeCodes: {
          market: "MARKET",
          limit: "LIMIT",
          stop_market: "SL-M",
          stop_limit: "SL"
        },
        validityCodes: {
          day: "DAY",
          ioc: "IOC"
        },
        productCodesByMarket: {
          delivery: {
            NSE: "D",
            BSE: "D",
            NFO: "D",
            BFO: "D",
            MCX: "D",
            CDS: "D"
          },
          intraday: {
            NSE: "I",
            BSE: "I",
            NFO: "I",
            BFO: "I",
            MCX: "I",
            CDS: "I"
          }
        },
        liveEnabledOrderTypes: liveEnabledPricedOrderTypes
      };

    case "zerodha_kite":
      return {
        providerCode: code,
        policyReference,
        providerInstrumentReferenceRequired: true,
        providerMarketCodeRequired: true,
        marketCodes: {
          NSE: "NSE",
          BSE: "BSE",
          NFO: "NFO",
          CDS: "CDS",
          MCX: "MCX"
        },
        orderTypeCodes: {
          market: "MARKET",
          limit: "LIMIT",
          stop_market: "SL-M",
          stop_limit: "SL"
        },
        validityCodes: {
          day: "DAY",
          ioc: "IOC"
        },
        productCodesByMarket: {
          delivery: {
            NSE: "CNC",
            BSE: "CNC"
          },
          intraday: {
            NSE: "MIS",
            BSE: "MIS",
            NFO: "MIS",
            CDS: "MIS",
            MCX: "MIS"
          }
        },
        liveEnabledOrderTypes: liveEnabledPricedOrderTypes
      };

    case "dhanhq_partner":
      return {
        providerCode: code,
        policyReference,
        providerInstrumentReferenceRequired: true,
        providerMarketCodeRequired: true,
        marketCodes: {
          NSE: "NSE_EQ",
          BSE: "BSE_EQ",
          NFO: "NSE_FNO",
          BFO: "BSE_FNO",
          MCX: "MCX_COMM"
        },
        orderTypeCodes: {
          market: "MARKET",
          limit: "LIMIT",
          stop_market: "STOP_LOSS_MARKET",
          stop_limit: "STOP_LOSS"
        },
        validityCodes: {
          day: "DAY",
          ioc: "IOC"
        },
        productCodesByMarket: {
          delivery: {
            NSE: "CNC",
            BSE: "CNC"
          },
          intraday: {
            NSE: "INTRADAY",
            BSE: "INTRADAY",
            NFO: "INTRADAY",
            BFO: "INTRADAY",
            MCX: "INTRADAY"
          }
        },
        liveEnabledOrderTypes: liveEnabledPricedOrderTypes
      };
  }
}
