export type PublicBrokerActivationState =
  | "credentials_required"
  | "external_approval_required"
  | "partner_onboarding_required";

export interface PublicBrokerReadiness {
  readonly code: "zerodha_kite" | "upstox" | "dhanhq_partner";
  readonly displayName: string;
  readonly authorization: string;
  readonly activationState: PublicBrokerActivationState;
  readonly statusLabel: string;
  readonly note: string;
  readonly reviewedAt: string;
}

export const publicBrokerReadiness: readonly PublicBrokerReadiness[] = [
  {
    code: "zerodha_kite",
    displayName: "Zerodha Kite Connect",
    authorization: "Broker-hosted login + request-token exchange",
    activationState: "credentials_required",
    statusLabel: "App credentials required",
    note: "NIVEDGE can use the official server-side handshake after an API key, API secret and registered redirect URL are provisioned. Secrets and access tokens must never be exposed to the browser.",
    reviewedAt: "2026-12-01"
  },
  {
    code: "upstox",
    displayName: "Upstox",
    authorization: "OAuth 2.0 authorization-code flow",
    activationState: "external_approval_required",
    statusLabel: "Business onboarding paused",
    note: "The OAuth flow is documented, but Upstox currently states that new Business API onboarding for third-party fintechs is paused. NIVEDGE therefore does not expose a public connect button.",
    reviewedAt: "2026-12-01"
  },
  {
    code: "dhanhq_partner",
    displayName: "DhanHQ Partner",
    authorization: "Partner consent flow",
    activationState: "partner_onboarding_required",
    statusLabel: "Partner onboarding required",
    note: "Dhan partner connections require provider onboarding and partner credentials before the user-consent flow can be activated.",
    reviewedAt: "2026-12-01"
  }
] as const;
