import {
  brokerDerivativeDraftKey,
  brokerDerivativePriceAligned,
  estimateBrokerDerivativeDraft,
  type BrokerDerivativeDraft
} from "./broker-derivative-paper-drafts";
import {
  brokerDerivativeLiveMarkAgeMs,
  type BrokerDerivativePaperMarkInput,
  type BrokerDerivativePlanBoundary
} from "./broker-derivative-paper-mark";

export type BrokerDerivativePaperExitReason = "manual" | "stop_loss" | "target";

export interface BrokerDerivativePaperFillEvidence {
  readonly instrument: string;
  readonly instrumentToken: number;
  readonly source: "quote_snapshot" | "live_stream";
  readonly observedAt: string;
  readonly simulatedAt: string;
  readonly price: number;
}

export interface BrokerDerivativePaperOpenPosition {
  readonly id: string;
  readonly status: "open";
  readonly draft: BrokerDerivativeDraft;
  readonly openedAt: string;
  readonly entry: BrokerDerivativePaperFillEvidence;
}

export interface BrokerDerivativePaperClosedPosition {
  readonly id: string;
  readonly status: "closed";
  readonly draft: BrokerDerivativeDraft;
  readonly openedAt: string;
  readonly entry: BrokerDerivativePaperFillEvidence;
  readonly closedAt: string;
  readonly exit: BrokerDerivativePaperFillEvidence;
  readonly exitReason: BrokerDerivativePaperExitReason;
  readonly grossResult: number;
  readonly netResultAfterPlanCosts: number;
}

export type BrokerDerivativePaperPosition =
  | BrokerDerivativePaperOpenPosition
  | BrokerDerivativePaperClosedPosition;

export interface BrokerDerivativePaperPositionMark {
  readonly positionId: string;
  readonly source: "quote_snapshot" | "live_stream";
  readonly observedAt: string;
  readonly markPrice: number;
  readonly totalUnits: number;
  readonly grossUnrealizedPnl: number;
  readonly netScenarioAfterPlanCosts: number;
  readonly boundary: BrokerDerivativePlanBoundary;
}

const storageKey = "nivedge.broker-derivative-paper-positions.v1";
const positionLimit = 30;
export const brokerDerivativePaperPositionChangedEventName =
  "nivedge:broker-derivative-paper-position-changed";

function finitePositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 64 &&
    /(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

function safeDraft(value: unknown): BrokerDerivativeDraft | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  try {
    estimateBrokerDerivativeDraft(value as BrokerDerivativeDraft);
    return value as BrokerDerivativeDraft;
  } catch {
    return null;
  }
}

function readFill(
  value: unknown,
  draft: BrokerDerivativeDraft
): BrokerDerivativePaperFillEvidence | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const keys = Object.keys(raw).sort().join(",");
  if (keys !== "instrument,instrumentToken,observedAt,price,simulatedAt,source" ||
      raw.instrument !== draft.instrument ||
      raw.instrumentToken !== draft.instrumentToken ||
      (raw.source !== "quote_snapshot" && raw.source !== "live_stream") ||
      !validTimestamp(raw.observedAt) ||
      !validTimestamp(raw.simulatedAt) ||
      !finitePositive(raw.price) ||
      !brokerDerivativePriceAligned(raw.price, draft.tickSize) ||
      Date.parse(raw.simulatedAt) < Date.parse(raw.observedAt)) {
    return null;
  }
  return Object.freeze({
    instrument: raw.instrument,
    instrumentToken: raw.instrumentToken,
    source: raw.source,
    observedAt: new Date(raw.observedAt).toISOString(),
    simulatedAt: new Date(raw.simulatedAt).toISOString(),
    price: raw.price
  });
}

function requireExactMark(
  draft: BrokerDerivativeDraft,
  mark: BrokerDerivativePaperMarkInput,
  nowMs: number
) {
  if (!Number.isFinite(nowMs) || nowMs < 0 ||
      mark.instrument !== draft.instrument ||
      mark.instrumentToken !== draft.instrumentToken ||
      !finitePositive(mark.lastPrice) ||
      !brokerDerivativePriceAligned(mark.lastPrice, draft.tickSize) ||
      (mark.source !== "quote_snapshot" && mark.source !== "live_stream") ||
      !validTimestamp(mark.observedAt)) {
    throw new TypeError("Current market evidence does not match this derivative paper contract.");
  }
  const observedMs = Date.parse(mark.observedAt);
  if (observedMs > nowMs + 2_000) {
    throw new TypeError("Current market evidence is timestamped in the future.");
  }
  if (brokerDerivativeLiveMarkAgeMs(mark.observedAt, nowMs) > 25_000) {
    throw new RangeError("Current market evidence is older than the 25 second paper-fill window.");
  }
}

function requireFillPlanCompatibility(
  draft: BrokerDerivativeDraft,
  fillPrice: number
) {
  if (draft.direction === "long") {
    if (fillPrice <= draft.stop) {
      throw new RangeError("A long simulated entry cannot open at or beyond the saved stop.");
    }
    if (draft.target !== null && fillPrice >= draft.target) {
      throw new RangeError("A long simulated entry cannot open at or beyond the saved target.");
    }
    return;
  }
  if (fillPrice >= draft.stop) {
    throw new RangeError("A short simulated entry cannot open at or beyond the saved stop.");
  }
  if (draft.target !== null && fillPrice <= draft.target) {
    throw new RangeError("A short simulated entry cannot open at or beyond the saved target.");
  }
}

function positionId(draft: BrokerDerivativeDraft, simulatedAt: string) {
  return "broker-derivative-paper:" +
    brokerDerivativeDraftKey(draft) + "@" + simulatedAt;
}

function boundaryFor(
  draft: BrokerDerivativeDraft,
  price: number
): BrokerDerivativePlanBoundary {
  if (draft.direction === "long") {
    if (price <= draft.stop) return "stop_reached";
    if (draft.target !== null && price >= draft.target) return "target_reached";
  } else {
    if (price >= draft.stop) return "stop_reached";
    if (draft.target !== null && price <= draft.target) return "target_reached";
  }
  return "inside_plan";
}

function pnl(
  direction: BrokerDerivativeDraft["direction"],
  entry: number,
  mark: number,
  units: number
) {
  return (direction === "long" ? mark - entry : entry - mark) * units;
}

export function createBrokerDerivativePaperPosition(
  draft: BrokerDerivativeDraft,
  mark: BrokerDerivativePaperMarkInput,
  nowMs = Date.now()
): BrokerDerivativePaperOpenPosition {
  const estimate = estimateBrokerDerivativeDraft(draft);
  requireExactMark(draft, mark, nowMs);
  requireFillPlanCompatibility(draft, mark.lastPrice);
  const simulatedAt = new Date(nowMs).toISOString();
  const entry: BrokerDerivativePaperFillEvidence = Object.freeze({
    instrument: draft.instrument,
    instrumentToken: draft.instrumentToken,
    source: mark.source,
    observedAt: new Date(mark.observedAt).toISOString(),
    simulatedAt,
    price: mark.lastPrice
  });
  if (!Number.isSafeInteger(estimate.totalUnits) || estimate.totalUnits <= 0) {
    throw new RangeError("Verified derivative quantity is outside supported paper limits.");
  }
  return Object.freeze({
    id: positionId(draft, simulatedAt),
    status: "open",
    draft: Object.freeze({ ...draft }),
    openedAt: simulatedAt,
    entry
  });
}

export function markBrokerDerivativePaperPosition(
  position: BrokerDerivativePaperOpenPosition,
  mark: BrokerDerivativePaperMarkInput
): BrokerDerivativePaperPositionMark {
  const estimate = estimateBrokerDerivativeDraft(position.draft);
  if (position.status !== "open" ||
      mark.instrument !== position.draft.instrument ||
      mark.instrumentToken !== position.draft.instrumentToken ||
      !finitePositive(mark.lastPrice) ||
      !brokerDerivativePriceAligned(mark.lastPrice, position.draft.tickSize) ||
      (mark.source !== "quote_snapshot" && mark.source !== "live_stream") ||
      !validTimestamp(mark.observedAt) ||
      Date.parse(mark.observedAt) < Date.parse(position.openedAt)) {
    throw new TypeError("Paper position mark does not match the open derivative position.");
  }
  const grossUnrealizedPnl = pnl(
    position.draft.direction,
    position.entry.price,
    mark.lastPrice,
    estimate.totalUnits
  );
  const netScenarioAfterPlanCosts = grossUnrealizedPnl - estimate.costs;
  if (!Number.isFinite(grossUnrealizedPnl) || !Number.isFinite(netScenarioAfterPlanCosts)) {
    throw new RangeError("Paper position mark is outside supported numeric bounds.");
  }
  return Object.freeze({
    positionId: position.id,
    source: mark.source,
    observedAt: new Date(mark.observedAt).toISOString(),
    markPrice: mark.lastPrice,
    totalUnits: estimate.totalUnits,
    grossUnrealizedPnl,
    netScenarioAfterPlanCosts,
    boundary: boundaryFor(position.draft, mark.lastPrice)
  });
}

export function closeBrokerDerivativePaperPosition(
  position: BrokerDerivativePaperOpenPosition,
  mark: BrokerDerivativePaperMarkInput,
  exitReason: BrokerDerivativePaperExitReason,
  nowMs = Date.now()
): BrokerDerivativePaperClosedPosition {
  if (position.status !== "open") {
    throw new TypeError("Only an open broker derivative paper position can be closed.");
  }
  requireExactMark(position.draft, mark, nowMs);
  if (Date.parse(mark.observedAt) < Date.parse(position.openedAt)) {
    throw new TypeError("Exit market evidence cannot predate the simulated entry.");
  }
  const boundary = boundaryFor(position.draft, mark.lastPrice);
  if (exitReason === "stop_loss" && boundary !== "stop_reached") {
    throw new RangeError("Stop-loss exit reason requires the current mark to reach the saved stop.");
  }
  if (exitReason === "target" && boundary !== "target_reached") {
    throw new RangeError("Target exit reason requires the current mark to reach the saved target.");
  }
  if (!["manual", "stop_loss", "target"].includes(exitReason)) {
    throw new TypeError("Unsupported broker derivative paper exit reason.");
  }

  const estimate = estimateBrokerDerivativeDraft(position.draft);
  const simulatedAt = new Date(nowMs).toISOString();
  const exit: BrokerDerivativePaperFillEvidence = Object.freeze({
    instrument: position.draft.instrument,
    instrumentToken: position.draft.instrumentToken,
    source: mark.source,
    observedAt: new Date(mark.observedAt).toISOString(),
    simulatedAt,
    price: mark.lastPrice
  });
  const grossResult = pnl(
    position.draft.direction,
    position.entry.price,
    exit.price,
    estimate.totalUnits
  );
  const netResultAfterPlanCosts = grossResult - estimate.costs;
  if (!Number.isFinite(grossResult) || !Number.isFinite(netResultAfterPlanCosts)) {
    throw new RangeError("Closed paper result is outside supported numeric bounds.");
  }
  return Object.freeze({
    ...position,
    status: "closed",
    closedAt: simulatedAt,
    exit,
    exitReason,
    grossResult,
    netResultAfterPlanCosts
  });
}

export function parseBrokerDerivativePaperPosition(value: unknown): BrokerDerivativePaperPosition | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const draft = safeDraft(raw.draft);
  if (!draft ||
      typeof raw.id !== "string" ||
      raw.id.length < 16 ||
      raw.id.length > 240 ||
      !validTimestamp(raw.openedAt)) {
    return null;
  }
  const entry = readFill(raw.entry, draft);
  if (!entry || entry.simulatedAt !== new Date(raw.openedAt).toISOString() ||
      raw.id !== positionId(draft, entry.simulatedAt)) {
    return null;
  }

  if (raw.status === "open") {
    if (Object.keys(raw).sort().join(",") !== "draft,entry,id,openedAt,status") return null;
    try {
      requireFillPlanCompatibility(draft, entry.price);
      return Object.freeze({
        id: raw.id,
        status: "open",
        draft: Object.freeze({ ...draft }),
        openedAt: entry.simulatedAt,
        entry
      });
    } catch {
      return null;
    }
  }

  if (raw.status !== "closed" ||
      Object.keys(raw).sort().join(",") !==
        "closedAt,draft,entry,exit,exitReason,grossResult,id,netResultAfterPlanCosts,openedAt,status" ||
      !validTimestamp(raw.closedAt) ||
      !["manual", "stop_loss", "target"].includes(String(raw.exitReason)) ||
      typeof raw.grossResult !== "number" ||
      typeof raw.netResultAfterPlanCosts !== "number") {
    return null;
  }
  const exit = readFill(raw.exit, draft);
  if (!exit ||
      exit.simulatedAt !== new Date(raw.closedAt).toISOString() ||
      Date.parse(exit.simulatedAt) < Date.parse(entry.simulatedAt)) {
    return null;
  }
  const estimate = estimateBrokerDerivativeDraft(draft);
  const expectedGross = pnl(draft.direction, entry.price, exit.price, estimate.totalUnits);
  const expectedNet = expectedGross - estimate.costs;
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(expectedGross), Math.abs(expectedNet)) * 32;
  if (Math.abs(raw.grossResult - expectedGross) > tolerance ||
      Math.abs(raw.netResultAfterPlanCosts - expectedNet) > tolerance) {
    return null;
  }
  const boundary = boundaryFor(draft, exit.price);
  if (raw.exitReason === "stop_loss" && boundary !== "stop_reached") return null;
  if (raw.exitReason === "target" && boundary !== "target_reached") return null;

  return Object.freeze({
    id: raw.id,
    status: "closed",
    draft: Object.freeze({ ...draft }),
    openedAt: entry.simulatedAt,
    entry,
    closedAt: exit.simulatedAt,
    exit,
    exitReason: raw.exitReason as BrokerDerivativePaperExitReason,
    grossResult: expectedGross,
    netResultAfterPlanCosts: expectedNet
  });
}

export function readBrokerDerivativePaperPositions(): BrokerDerivativePaperPosition[] {
  const raw = sessionStorage.getItem(storageKey);
  if (!raw || raw.length > 196_000) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(parsed)) return [];
  const valid = parsed.slice(0, positionLimit).map(parseBrokerDerivativePaperPosition)
    .filter((item): item is BrokerDerivativePaperPosition => item !== null);
  return [...new Map(valid.map(item => [item.id, item])).values()];
}

function writePositions(positions: BrokerDerivativePaperPosition[]) {
  if (positions.length > positionLimit) {
    throw new RangeError("A browser tab can contain at most 30 broker derivative paper positions.");
  }
  sessionStorage.setItem(storageKey, JSON.stringify(positions));
}

export function openSessionBrokerDerivativePaperPosition(
  draft: BrokerDerivativeDraft,
  mark: BrokerDerivativePaperMarkInput,
  nowMs = Date.now()
) {
  const existing = readBrokerDerivativePaperPositions();
  const key = brokerDerivativeDraftKey(draft);
  if (existing.some(item =>
    item.status === "open" && brokerDerivativeDraftKey(item.draft) === key)) {
    throw new RangeError("This exact derivative contract already has an open simulated paper position in this tab.");
  }
  if (existing.length >= positionLimit) {
    throw new RangeError("Session derivative position limit reached.");
  }
  const position = createBrokerDerivativePaperPosition(draft, mark, nowMs);
  const positions = [position, ...existing];
  writePositions(positions);
  return { position, positions };
}

export function closeSessionBrokerDerivativePaperPosition(
  id: string,
  mark: BrokerDerivativePaperMarkInput,
  exitReason: BrokerDerivativePaperExitReason,
  nowMs = Date.now()
) {
  const positions = readBrokerDerivativePaperPositions();
  const index = positions.findIndex(item => item.id === id);
  if (index < 0 || positions[index].status !== "open") {
    throw new RangeError("Open broker derivative paper position was not found.");
  }
  const closed = closeBrokerDerivativePaperPosition(
    positions[index] as BrokerDerivativePaperOpenPosition,
    mark,
    exitReason,
    nowMs
  );
  const next = positions.map(item => item.id === id ? closed : item);
  writePositions(next);
  return { position: closed, positions: next };
}

export function removeClosedBrokerDerivativePaperPosition(id: string) {
  const positions = readBrokerDerivativePaperPositions();
  const target = positions.find(item => item.id === id);
  if (!target || target.status !== "closed") {
    throw new RangeError("Only a closed broker derivative paper position can be removed.");
  }
  const next = positions.filter(item => item.id !== id);
  writePositions(next);
  return next;
}
