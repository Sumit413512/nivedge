export interface ExternalMarketDataEnvironment {
  readonly [key: string]: string | undefined;
  readonly NEXT_PUBLIC_APP_ENV?: string;
  readonly NIVEDGE_EXTERNAL_MARKET_DATA_DISABLED?: string;
}

/**
 * Server-side public-market transport gate for deterministic rehearsals.
 *
 * Product browser rehearsal always disables outbound public market reads.
 * CI performance smoke can independently disable them with a server-only flag
 * so latency budgets measure NIVEDGE rendering rather than Kraken/ECB/network.
 *
 * This flag has no authorization value and never enables a provider.
 */
export function isExternalMarketDataDisabled(
  env: ExternalMarketDataEnvironment = process.env
): boolean {
  return (
    env.NEXT_PUBLIC_APP_ENV === "nivedge-product-rehearsal" ||
    env.NIVEDGE_EXTERNAL_MARKET_DATA_DISABLED === "true"
  );
}
