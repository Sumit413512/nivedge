export interface PublicCapabilityBoundary {
  readonly status: string;
  readonly detail: string;
  readonly accountStatus: string;
  readonly accountDetail: string;
}

/**
 * User-facing capability boundary for the current public NIVEDGE release.
 *
 * This is deliberately capability state, not real-time provider health. Runtime
 * pages may still show an individual provider as unavailable when a public read
 * fails. Keeping these statements in one module prevents Homepage, Trust and
 * other product surfaces from drifting into contradictory claims.
 */
export const publicMarketBoundary = Object.freeze({
  summary:
    "Live crypto spot + public perpetual context + daily ECB FX references are active; Indian broker quotes remain connection-gated.",
  metadataDescription:
    "Evidence-first market research and paper-trading terminal with active public crypto spot, crypto perpetual context and daily ECB FX references; Indian derivatives and live broker execution remain provider-gated.",
  footerSummary:
    "You can plan paper trades now. Saved Paper Trades history remains gated until durable customer storage and release checks are ready. Public crypto spot, crypto perpetual context and daily ECB FX references are active where available; Indian licensed derivatives feeds and live broker execution remain provider-gated, and unavailable values stay unavailable.",
  marketData: Object.freeze({
    status: "Public data active · Indian feed gated",
    detail:
      "Kraken public crypto spot and perpetual derivatives context plus daily ECB currency references are enabled. A licensed public Indian derivatives feed is not active, so unavailable Indian prices remain unavailable instead of being invented.",
    accountStatus: "Public + gated",
    accountDetail: "Crypto spot + perpetual + FX reference active; Indian derivatives feed gated"
  } satisfies PublicCapabilityBoundary),
  brokerAccess: Object.freeze({
    status: "Provider-gated",
    detail:
      "Production broker access requires provider-approved credentials and authorization. Protected Development broker reads are isolated from the public product and do not imply live order permission.",
    accountStatus: "Provider-gated",
    accountDetail: "Authorization is separate from customer sign-in and live execution"
  } satisfies PublicCapabilityBoundary),
  execution: Object.freeze({
    status: "Paper-first",
    detail:
      "Live broker order submission is disabled. Paper plans, simulated fills and paper outcomes are hypothetical and remain separate from real orders.",
    accountStatus: "Paper-first",
    accountDetail: "No live broker order submission"
  } satisfies PublicCapabilityBoundary),
  operatingSummary:
    "Public crypto spot, perpetual derivatives context and daily ECB FX reference capabilities are active. Licensed public Indian derivatives data and live broker order submission remain gated. This describes product capability, not real-time provider health."
} as const);
