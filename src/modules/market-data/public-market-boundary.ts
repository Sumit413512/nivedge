export interface PublicCapabilityBoundary {
  readonly status: string;
  readonly detail: string;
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
    "Live crypto spot + daily ECB FX references are active; Indian broker quotes remain connection-gated.",
  marketData: Object.freeze({
    status: "Public data active · Indian feed gated",
    detail:
      "Kraken public crypto spot data and daily ECB currency references are enabled. A licensed public Indian derivatives feed is not active, so unavailable Indian prices remain unavailable instead of being invented."
  }),
  brokerAccess: Object.freeze({
    status: "Provider-gated",
    detail:
      "Production broker access requires provider-approved credentials and authorization. Protected Development broker reads are isolated from the public product and do not imply live order permission."
  }),
  execution: Object.freeze({
    status: "Paper-first",
    detail:
      "Live broker order submission is disabled. Paper plans, simulated fills and paper outcomes are hypothetical and remain separate from real orders."
  }),
  operatingSummary:
    "Public crypto spot and daily ECB FX reference capabilities are active. Licensed public Indian derivatives data and live broker order submission remain gated. This describes product capability, not real-time provider health."
} as const);
