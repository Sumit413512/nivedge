import {
  brokerDerivativeDraftKey,
  estimateBrokerDerivativeDraft,
  type BrokerDerivativeDraft
} from "./broker-derivative-paper-drafts";

export type BrokerDerivativeMarkSource = "quote_snapshot" | "live_stream";
export type BrokerDerivativePlanBoundary = "inside_plan" | "stop_reached" | "target_reached";

export interface BrokerDerivativePaperMarkInput {
  readonly instrument: string;
  readonly instrumentToken: number;
  readonly lastPrice: number;
  readonly source: BrokerDerivativeMarkSource;
  readonly observedAt: string;
}

export interface BrokerDerivativePaperMark {
  readonly draftKey: string;
  readonly source: BrokerDerivativeMarkSource;
  readonly observedAt: string;
  readonly lastPrice: number;
  readonly totalUnits: number;
  readonly grossScenarioPnl: number;
  readonly netScenarioPnlAfterEnteredCosts: number;
  readonly priceMoveFromPlannedEntry: number;
  readonly boundary: BrokerDerivativePlanBoundary;
  readonly distanceToStopPrice: number;
  readonly distanceToTargetPrice: number | null;
}

function validObservedAt(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 64 &&
    /(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

export function markBrokerDerivativePaperDraft(
  draft: BrokerDerivativeDraft,
  mark: BrokerDerivativePaperMarkInput
): BrokerDerivativePaperMark {
  const estimate = estimateBrokerDerivativeDraft(draft);
  if (mark.instrument !== draft.instrument ||
      !Number.isSafeInteger(mark.instrumentToken) ||
      mark.instrumentToken !== draft.instrumentToken ||
      !Number.isFinite(mark.lastPrice) ||
      mark.lastPrice <= 0 ||
      (mark.source !== "quote_snapshot" && mark.source !== "live_stream") ||
      !validObservedAt(mark.observedAt)) {
    throw new TypeError("Paper mark does not match the saved derivative contract.");
  }

  const directionSign = draft.direction === "long" ? 1 : -1;
  const priceMoveFromPlannedEntry = directionSign * (mark.lastPrice - draft.entry);
  const grossScenarioPnl = priceMoveFromPlannedEntry * estimate.totalUnits;
  const netScenarioPnlAfterEnteredCosts = grossScenarioPnl - estimate.costs;
  const distanceToStopPrice = directionSign * (mark.lastPrice - draft.stop);
  const distanceToTargetPrice = draft.target === null
    ? null
    : directionSign * (draft.target - mark.lastPrice);

  let boundary: BrokerDerivativePlanBoundary = "inside_plan";
  if (distanceToStopPrice <= 0) {
    boundary = "stop_reached";
  } else if (distanceToTargetPrice !== null && distanceToTargetPrice <= 0) {
    boundary = "target_reached";
  }

  if (![priceMoveFromPlannedEntry, grossScenarioPnl, netScenarioPnlAfterEnteredCosts,
    distanceToStopPrice, distanceToTargetPrice ?? 0].every(Number.isFinite)) {
    throw new RangeError("Paper mark estimate is outside supported numeric bounds.");
  }

  return Object.freeze({
    draftKey: brokerDerivativeDraftKey(draft),
    source: mark.source,
    observedAt: new Date(mark.observedAt).toISOString(),
    lastPrice: mark.lastPrice,
    totalUnits: estimate.totalUnits,
    grossScenarioPnl,
    netScenarioPnlAfterEnteredCosts,
    priceMoveFromPlannedEntry,
    boundary,
    distanceToStopPrice,
    distanceToTargetPrice
  });
}

export function brokerDerivativeLiveMarkAgeMs(
  observedAt: string,
  nowMs = Date.now()
): number {
  if (!validObservedAt(observedAt) || !Number.isFinite(nowMs) || nowMs < 0) {
    throw new TypeError("Invalid paper mark clock.");
  }
  return Math.max(0, nowMs - Date.parse(observedAt));
}

export function brokerDerivativeLiveMarkFresh(
  observedAt: string,
  nowMs = Date.now(),
  staleAfterMs = 25_000
): boolean {
  if (!Number.isFinite(staleAfterMs) || staleAfterMs <= 0) {
    throw new TypeError("Invalid stale threshold.");
  }
  return brokerDerivativeLiveMarkAgeMs(observedAt, nowMs) <= staleAfterMs;
}
