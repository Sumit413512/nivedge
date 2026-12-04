import {
  decodeBrowserMarketMonitoringState,
  emptyBrowserMarketMonitoringState,
  type BrowserMarketMonitoringState,
} from "./browser-market-monitoring";

export type AccountMarketMonitoringContext =
  | { readonly status: "browser-only" }
  | { readonly status: "signed-out" }
  | { readonly status: "unavailable" }
  | { readonly status: "ready"; readonly state: BrowserMarketMonitoringState };

export type AccountMarketMonitoringResult =
  | { readonly ok: true; readonly state: BrowserMarketMonitoringState }
  | { readonly ok: false; readonly message: string };

export function accountMarketMonitoringState(
  watchlistRows: readonly { instrument_key: unknown }[] | null,
  alertRows:
    | readonly {
        alert_id: unknown;
        instrument_key: unknown;
        direction: unknown;
        target: unknown;
        enabled: unknown;
        created_at: unknown;
      }[]
    | null,
): BrowserMarketMonitoringState {
  if (!watchlistRows || !alertRows) return emptyBrowserMarketMonitoringState();

  return decodeBrowserMarketMonitoringState({
    version: 1,
    instruments: watchlistRows.map((row) => row.instrument_key),
    alerts: alertRows.map((row) => ({
      id: row.alert_id,
      instrumentKey: row.instrument_key,
      direction: row.direction,
      target: typeof row.target === "number" ? row.target : Number(row.target),
      enabled: row.enabled,
      createdAt: row.created_at,
    })),
  });
}
