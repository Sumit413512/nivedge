export type WatchInstrumentKey =
  | "NIFTY"
  | "BANKNIFTY"
  | "FINNIFTY"
  | "crypto:spot:BTCUSD"
  | "crypto:spot:ETHUSD"
  | "crypto:spot:SOLUSD"
  | "crypto:spot:XRPUSD"
  | "crypto:perpetual:BTCUSD"
  | "crypto:perpetual:ETHUSD"
  | "crypto:perpetual:SOLUSD"
  | "crypto:perpetual:XRPUSD";

export type PriceAlertDirection = "above" | "below";

export interface BrowserPriceAlert {
  readonly id: string;
  readonly instrumentKey: WatchInstrumentKey;
  readonly direction: PriceAlertDirection;
  readonly target: number;
  readonly enabled: boolean;
  readonly createdAt: string;
}

export interface BrowserMarketMonitoringState {
  readonly version: 1;
  readonly instruments: readonly WatchInstrumentKey[];
  readonly alerts: readonly BrowserPriceAlert[];
}

export type PriceAlertEvaluation =
  | { readonly status: "disabled"; readonly reason: string }
  | { readonly status: "unavailable"; readonly reason: string }
  | { readonly status: "waiting"; readonly currentPrice: number }
  | { readonly status: "triggered"; readonly currentPrice: number };

export const marketMonitoringStorageKey = "nivedge.market-monitoring.v1";
export const legacyMarketWatchlistStorageKey = "nivedge.market-watchlist.v1";

export const watchInstrumentCatalog: readonly {
  readonly key: WatchInstrumentKey;
  readonly symbol: string;
  readonly label: string;
  readonly segment: "Indian index" | "Crypto spot" | "Crypto perpetual";
}[] = Object.freeze([
  { key: "NIFTY", symbol: "NIFTY", label: "Nifty 50", segment: "Indian index" },
  { key: "BANKNIFTY", symbol: "BANKNIFTY", label: "Nifty Bank", segment: "Indian index" },
  { key: "FINNIFTY", symbol: "FINNIFTY", label: "Nifty Financial Services", segment: "Indian index" },
  { key: "crypto:spot:BTCUSD", symbol: "BTCUSD", label: "Bitcoin / USD", segment: "Crypto spot" },
  { key: "crypto:spot:ETHUSD", symbol: "ETHUSD", label: "Ethereum / USD", segment: "Crypto spot" },
  { key: "crypto:spot:SOLUSD", symbol: "SOLUSD", label: "Solana / USD", segment: "Crypto spot" },
  { key: "crypto:spot:XRPUSD", symbol: "XRPUSD", label: "XRP / USD", segment: "Crypto spot" },
  { key: "crypto:perpetual:BTCUSD", symbol: "BTCUSD", label: "Bitcoin / USD perpetual", segment: "Crypto perpetual" },
  { key: "crypto:perpetual:ETHUSD", symbol: "ETHUSD", label: "Ethereum / USD perpetual", segment: "Crypto perpetual" },
  { key: "crypto:perpetual:SOLUSD", symbol: "SOLUSD", label: "Solana / USD perpetual", segment: "Crypto perpetual" },
  { key: "crypto:perpetual:XRPUSD", symbol: "XRPUSD", label: "XRP / USD perpetual", segment: "Crypto perpetual" }
] as const);

const watchKeys = new Set<WatchInstrumentKey>(
  watchInstrumentCatalog.map((instrument) => instrument.key)
);

const MAX_INSTRUMENTS = watchInstrumentCatalog.length;
export const maxBrowserPriceAlerts = 100;
const MAX_TARGET = 1_000_000_000_000;
const MAX_ID_LENGTH = 80;

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function readWatchInstrumentKey(value: unknown): WatchInstrumentKey | null {
  return typeof value === "string" && watchKeys.has(value as WatchInstrumentKey)
    ? value as WatchInstrumentKey
    : null;
}

function readAlertId(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.length < 1 ||
    value.length > MAX_ID_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return null;
  }
  return value;
}

function readCreatedAt(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toISOString();
}

export function readPriceAlertTarget(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > MAX_TARGET) {
    return null;
  }
  return value;
}

function readPriceAlert(value: unknown): BrowserPriceAlert | null {
  const item = record(value);
  if (!item) return null;

  const id = readAlertId(item.id);
  const instrumentKey = readWatchInstrumentKey(item.instrumentKey);
  const direction =
    item.direction === "above" || item.direction === "below"
      ? item.direction
      : null;
  const target = readPriceAlertTarget(item.target);
  const enabled = typeof item.enabled === "boolean" ? item.enabled : null;
  const createdAt = readCreatedAt(item.createdAt);

  if (
    !id ||
    !instrumentKey ||
    !direction ||
    target === null ||
    enabled === null ||
    !createdAt
  ) {
    return null;
  }

  return Object.freeze({
    id,
    instrumentKey,
    direction,
    target,
    enabled,
    createdAt
  });
}

export function emptyBrowserMarketMonitoringState(): BrowserMarketMonitoringState {
  return Object.freeze({
    version: 1 as const,
    instruments: Object.freeze([]),
    alerts: Object.freeze([])
  });
}

export function decodeBrowserMarketMonitoringState(
  value: unknown
): BrowserMarketMonitoringState {
  const root = record(value);
  if (!root || root.version !== 1) return emptyBrowserMarketMonitoringState();

  const rawInstruments = Array.isArray(root.instruments) ? root.instruments : [];
  const instruments = [
    ...new Set(
      rawInstruments
        .slice(0, MAX_INSTRUMENTS * 2)
        .map(readWatchInstrumentKey)
        .filter((item): item is WatchInstrumentKey => item !== null)
    )
  ].slice(0, MAX_INSTRUMENTS);

  const rawAlerts = Array.isArray(root.alerts) ? root.alerts : [];
  const alertIds = new Set<string>();
  const alerts: BrowserPriceAlert[] = [];
  for (const rawAlert of rawAlerts.slice(0, maxBrowserPriceAlerts * 2)) {
    const alert = readPriceAlert(rawAlert);
    if (!alert || alertIds.has(alert.id)) continue;
    alertIds.add(alert.id);
    alerts.push(alert);
    if (alerts.length >= maxBrowserPriceAlerts) break;
  }

  return Object.freeze({
    version: 1 as const,
    instruments: Object.freeze(instruments),
    alerts: Object.freeze(alerts)
  });
}

export function decodeLegacyIndexWatchlist(value: unknown): readonly WatchInstrumentKey[] {
  if (!Array.isArray(value)) return Object.freeze([]);
  const migrated = [
    ...new Set(
      value
        .map(readWatchInstrumentKey)
        .filter(
          (item): item is WatchInstrumentKey =>
            item === "NIFTY" || item === "BANKNIFTY" || item === "FINNIFTY"
        )
    )
  ];
  return Object.freeze(migrated);
}

export function serializeBrowserMarketMonitoringState(
  state: BrowserMarketMonitoringState
): string {
  const sanitized = decodeBrowserMarketMonitoringState(state);
  return JSON.stringify(sanitized);
}

export function withWatchInstrument(
  state: BrowserMarketMonitoringState,
  instrumentKey: WatchInstrumentKey,
  watched: boolean
): BrowserMarketMonitoringState {
  const current = decodeBrowserMarketMonitoringState(state);
  const next = new Set(current.instruments);
  if (watched) next.add(instrumentKey);
  else next.delete(instrumentKey);

  return Object.freeze({
    ...current,
    instruments: Object.freeze([...next])
  });
}

export function withPriceAlert(
  state: BrowserMarketMonitoringState,
  alert: BrowserPriceAlert
): BrowserMarketMonitoringState {
  const current = decodeBrowserMarketMonitoringState(state);
  const normalized = readPriceAlert(alert);
  if (!normalized) throw new TypeError("Invalid price alert.");

  const existing = current.alerts.some((item) => item.id === normalized.id);
  if (!existing && current.alerts.length >= maxBrowserPriceAlerts) {
    throw new RangeError("Price alert limit reached.");
  }

  return Object.freeze({
    ...current,
    instruments: existing || current.instruments.includes(normalized.instrumentKey)
      ? current.instruments
      : Object.freeze([...current.instruments, normalized.instrumentKey]),
    alerts: Object.freeze(existing
      ? current.alerts.map((item) => item.id === normalized.id ? normalized : item)
      : [...current.alerts, normalized])
  });
}

export function withoutPriceAlert(
  state: BrowserMarketMonitoringState,
  alertId: string
): BrowserMarketMonitoringState {
  const current = decodeBrowserMarketMonitoringState(state);
  return Object.freeze({
    ...current,
    alerts: Object.freeze(current.alerts.filter((alert) => alert.id !== alertId))
  });
}

export function evaluatePriceAlert(
  alert: BrowserPriceAlert,
  currentPrice: number | null | undefined
): PriceAlertEvaluation {
  if (!alert.enabled) {
    return Object.freeze({
      status: "disabled" as const,
      reason: "Alert is disabled."
    });
  }

  if (
    currentPrice === null ||
    currentPrice === undefined ||
    !Number.isFinite(currentPrice) ||
    currentPrice <= 0
  ) {
    return Object.freeze({
      status: "unavailable" as const,
      reason: "Current market price is unavailable."
    });
  }

  const triggered =
    alert.direction === "above"
      ? currentPrice >= alert.target
      : currentPrice <= alert.target;

  return Object.freeze(
    triggered
      ? { status: "triggered" as const, currentPrice }
      : { status: "waiting" as const, currentPrice }
  );
}
