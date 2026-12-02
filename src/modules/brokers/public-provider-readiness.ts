export type PublicBrokerActivationState =
  | "credentials_required"
  | "external_approval_required"
  | "partner_onboarding_required"
  | "market_data_public";

export interface PublicBrokerReadiness {
  readonly code: "zerodha_kite" | "upstox" | "dhanhq_partner" | "kraken_spot" | "kraken_futures";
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
    note: "NIVEDGE now has a validated official login-URL builder; activation still requires an API key, API secret and registered redirect URL. Secrets and access tokens must never be exposed to the browser.",
    reviewedAt: "2026-12-01"
  },
  {
    code: "upstox",
    displayName: "Upstox",
    authorization: "OAuth 2.0 authorization-code flow",
    activationState: "external_approval_required",
    statusLabel: "Business onboarding paused",
    note: "NIVEDGE now has a validated OAuth authorization-URL builder, but Upstox currently states that new Business API onboarding for third-party fintechs is paused. NIVEDGE therefore does not expose a public connect button.",
    reviewedAt: "2026-12-01"
  },
  {
    code: "kraken_spot",
    displayName: "Kraken Spot",
    authorization: "Public spot-market REST data · private trading not activated",
    activationState: "market_data_public",
    statusLabel: "Public market data active",
    note: "NIVEDGE uses Kraken's public ticker endpoint for venue-specific crypto spot context. No Kraken API key or secret is requested, stored or exposed. Private account trading remains disabled.",
    reviewedAt: "2026-12-01"
  },
  {
    code: "kraken_futures",
    displayName: "Kraken Futures",
    authorization: "Public derivatives REST data · private futures trading not activated",
    activationState: "market_data_public",
    statusLabel: "Public derivatives data active",
    note: "NIVEDGE reads Kraken Futures public perpetual ticker context for venue-specific mark/index price, open interest and provider funding values. No derivatives API key or secret is requested, stored or exposed. Leveraged/private futures trading remains disabled.",
    reviewedAt: "2026-12-02"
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
