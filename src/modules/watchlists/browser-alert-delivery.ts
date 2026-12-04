import type {
  PriceAlertEvaluation,
  WatchInstrumentKey,
} from "./browser-market-monitoring";

export const browserAlertDeliveryStorageKey =
  "nivedge.market-alert-delivery.v1";

export interface BrowserAlertDeliveryEvaluation {
  readonly alertId: string;
  readonly instrumentKey: WatchInstrumentKey;
  readonly evaluation: PriceAlertEvaluation;
}

export interface BrowserAlertDeliveryState {
  readonly version: 1;
  readonly triggeredAlertIds: readonly string[];
}

export interface BrowserAlertDeliveryPlan {
  readonly state: BrowserAlertDeliveryState;
  readonly deliveries: readonly {
    readonly alertId: string;
    readonly instrumentKey: WatchInstrumentKey;
    readonly currentPrice: number;
  }[];
}

const maxTrackedAlerts = 100;
const maxAlertIdLength = 80;

function validAlertId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= maxAlertIdLength &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

export function emptyBrowserAlertDeliveryState(): BrowserAlertDeliveryState {
  return Object.freeze({
    version: 1 as const,
    triggeredAlertIds: Object.freeze([]),
  });
}

export function decodeBrowserAlertDeliveryState(
  value: unknown,
): BrowserAlertDeliveryState {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    (value as { version?: unknown }).version !== 1
  ) {
    return emptyBrowserAlertDeliveryState();
  }

  const raw = (value as { triggeredAlertIds?: unknown }).triggeredAlertIds;
  const ids = Array.isArray(raw)
    ? [...new Set(raw.filter(validAlertId))].slice(0, maxTrackedAlerts)
    : [];
  return Object.freeze({
    version: 1 as const,
    triggeredAlertIds: Object.freeze(ids),
  });
}

export function planBrowserAlertDeliveries(
  rawState: BrowserAlertDeliveryState,
  evaluations: readonly BrowserAlertDeliveryEvaluation[],
  canDeliver: boolean,
): BrowserAlertDeliveryPlan {
  const state = decodeBrowserAlertDeliveryState(rawState);
  const tracked = new Set(state.triggeredAlertIds);
  const activeIds = new Set<string>();
  const deliveries: BrowserAlertDeliveryPlan["deliveries"][number][] = [];

  for (const item of evaluations.slice(0, maxTrackedAlerts)) {
    if (!validAlertId(item.alertId)) continue;
    activeIds.add(item.alertId);
    if (
      item.evaluation.status === "waiting" ||
      item.evaluation.status === "disabled"
    ) {
      tracked.delete(item.alertId);
      continue;
    }
    if (item.evaluation.status !== "triggered") continue;
    if (tracked.has(item.alertId) || !canDeliver) continue;
    tracked.add(item.alertId);
    deliveries.push(
      Object.freeze({
        alertId: item.alertId,
        instrumentKey: item.instrumentKey,
        currentPrice: item.evaluation.currentPrice,
      }),
    );
  }

  for (const id of tracked) {
    if (!activeIds.has(id)) tracked.delete(id);
  }

  return Object.freeze({
    state: Object.freeze({
      version: 1 as const,
      triggeredAlertIds: Object.freeze([...tracked].slice(0, maxTrackedAlerts)),
    }),
    deliveries: Object.freeze(deliveries),
  });
}
