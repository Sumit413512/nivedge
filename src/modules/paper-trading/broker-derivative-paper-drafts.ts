import { calculatePaperPlan, type PaperTradeDirection } from "../../domain/paper-trading";
import { readBrokerWorkflowInstrument } from "../brokers/workflow-context";

export interface BrokerDerivativeContract {
  readonly exchange: "NFO" | "BFO";
  readonly instrument: string;
  readonly symbol: string;
  readonly instrumentToken: number;
  readonly exchangeToken: string;
  readonly name: string | null;
  readonly expiry: string;
  readonly strike: number | null;
  readonly tickSize: number;
  readonly lotSize: number;
  readonly instrumentType: "CE" | "PE" | "FUT";
  readonly segment: string;
}

export interface BrokerDerivativeDraft extends BrokerDerivativeContract {
  readonly metadataRetrievedAt: string;
  readonly direction: PaperTradeDirection;
  readonly lots: number;
  readonly entry: number;
  readonly stop: number;
  readonly target: number | null;
  readonly fees: number;
  readonly slippagePerUnit: number;
  readonly note: string;
}

const storageKey = "nivedge.broker-derivative-paper-drafts.v1";
const limit = 30;
export const brokerDerivativeDraftBackupMaxBytes = 196000;
export const brokerDerivativeDraftChangedEventName = "nivedge:broker-derivative-draft-changed";
const contractFields = new Set([
  "exchange", "instrument", "symbol", "instrumentToken", "exchangeToken", "name", "expiry", "strike",
  "tickSize", "lotSize", "instrumentType", "segment"
]);
const draftFields = new Set([
  ...contractFields,
  "metadataRetrievedAt", "direction", "lots", "entry", "stop", "target",
  "fees", "slippagePerUnit", "note"
]);

function positiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function nonNegativeFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validExpiry(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

function validRetrievedAt(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 &&
    /(Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
}

export function readBrokerDerivativeContract(value: unknown): BrokerDerivativeContract | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const keys = Object.keys(raw);
  if (keys.some(key => !draftFields.has(key))) return null;

  const exchange = raw.exchange;
  const symbol = typeof raw.symbol === "string" ? raw.symbol.trim().toUpperCase() : "";
  const instrument = typeof raw.instrument === "string" ? raw.instrument.trim().toUpperCase() : "";
  const workflow = readBrokerWorkflowInstrument(instrument);
  const exchangeToken = typeof raw.exchangeToken === "string" ? raw.exchangeToken.trim() : "";
  const instrumentToken = typeof raw.instrumentToken === "number" ? raw.instrumentToken : Number.NaN;
  const expiry = typeof raw.expiry === "string" ? raw.expiry : "";
  const tickSize = typeof raw.tickSize === "number" ? raw.tickSize : Number.NaN;
  const lotSize = typeof raw.lotSize === "number" ? raw.lotSize : Number.NaN;
  const instrumentType = typeof raw.instrumentType === "string" ? raw.instrumentType.trim().toUpperCase() : "";
  const segment = typeof raw.segment === "string" ? raw.segment.trim().toUpperCase() : "";
  const name = raw.name === null ? null : typeof raw.name === "string" && raw.name.length <= 160 ? raw.name : undefined;
  const strike = raw.strike === null ? null : raw.strike;

  if ((exchange !== "NFO" && exchange !== "BFO") ||
      !workflow || workflow.exchange !== exchange || workflow.symbol !== symbol ||
      instrument !== exchange + ":" + symbol ||
      !Number.isSafeInteger(instrumentToken) || instrumentToken <= 0 ||
      instrumentToken > 0xffff_ffff || !/^\d{1,20}$/.test(exchangeToken) ||
      name === undefined || !validExpiry(expiry) ||
      !positiveFinite(tickSize) ||
      !Number.isSafeInteger(lotSize) || lotSize <= 0 || lotSize > 10_000_000 ||
      !["CE", "PE", "FUT"].includes(instrumentType) ||
      !new RegExp("^" + exchange + "-[A-Z0-9_-]{1,16}$").test(segment)) {
    return null;
  }

  if ((instrumentType === "CE" || instrumentType === "PE") &&
      (!positiveFinite(strike))) return null;
  if (instrumentType === "FUT" && strike !== null &&
      (!nonNegativeFinite(strike) || strike !== 0)) return null;

  return Object.freeze({
    exchange,
    instrument,
    symbol,
    instrumentToken,
    exchangeToken,
    name,
    expiry,
    strike: instrumentType === "FUT" ? null : Number(strike),
    tickSize,
    lotSize,
    instrumentType: instrumentType as BrokerDerivativeContract["instrumentType"],
    segment
  });
}

export function brokerDerivativeDraftKey(
  value: Pick<BrokerDerivativeContract, "exchange" | "symbol" | "instrumentToken">
): string {
  return value.exchange + ":" + value.symbol + ":" + value.instrumentToken;
}

function indiaDate(nowMs: number): string {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new TypeError("Invalid clock.");
  return new Date(nowMs + 19_800_000).toISOString().slice(0, 10);
}

export function brokerDerivativeContractExpired(
  expiry: string,
  nowMs = Date.now()
): boolean {
  if (!validExpiry(expiry)) throw new TypeError("Invalid expiry.");
  return expiry < indiaDate(nowMs);
}

export function brokerDerivativePriceAligned(value: number, tickSize: number): boolean {
  if (!positiveFinite(value) || !positiveFinite(tickSize)) return false;
  const units = value / tickSize;
  if (!Number.isFinite(units)) return false;
  const nearest = Math.round(units);
  const tolerance = 1e-9 * Math.max(1, Math.abs(units));
  return Math.abs(units - nearest) <= tolerance;
}

export function estimateBrokerDerivativeDraft(draft: BrokerDerivativeDraft) {
  const contract = readBrokerDerivativeContract(draft);
  if (!contract || !validRetrievedAt(draft.metadataRetrievedAt) ||
      draft.direction !== "long" && draft.direction !== "short" ||
      !Number.isSafeInteger(draft.lots) || draft.lots <= 0 || draft.lots > 100_000 ||
      typeof draft.note !== "string" || draft.note.length > 500 ||
      !nonNegativeFinite(draft.fees) || !nonNegativeFinite(draft.slippagePerUnit) ||
      !brokerDerivativePriceAligned(draft.entry, contract.tickSize) ||
      !brokerDerivativePriceAligned(draft.stop, contract.tickSize) ||
      (draft.target !== null && !brokerDerivativePriceAligned(draft.target, contract.tickSize))) {
    throw new TypeError("Invalid broker derivative paper draft.");
  }

  const totalUnits = draft.lots * contract.lotSize;
  if (!Number.isSafeInteger(totalUnits) || totalUnits <= 0) {
    throw new RangeError("Derivative paper quantity is too large.");
  }

  const plan = calculatePaperPlan({
    direction: draft.direction,
    quantity: totalUnits,
    intendedEntry: draft.entry,
    stopLoss: draft.stop,
    target: draft.target
  });
  const costs = draft.fees + draft.slippagePerUnit * totalUnits;
  const risk = plan.riskAmount + costs;
  const reward = plan.rewardAmount === null ? null : plan.rewardAmount - costs;
  const breakEven = draft.entry +
    (draft.direction === "long" ? 1 : -1) * costs / totalUnits;
  const grossPriceValueReference = plan.notional;

  if (![costs, risk, reward ?? 0, breakEven, grossPriceValueReference].every(Number.isFinite) ||
      risk <= 0 || grossPriceValueReference <= 0) {
    throw new RangeError("Invalid derivative estimate.");
  }

  return Object.freeze({
    totalUnits,
    costs,
    risk,
    reward,
    breakEven,
    riskReward: reward === null ? null : reward / risk,
    grossPriceValueReference
  });
}

function readDraft(value: unknown): BrokerDerivativeDraft | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== draftFields.size || keys.some(key => !draftFields.has(key))) return null;
  const raw = value as BrokerDerivativeDraft;
  const contract = readBrokerDerivativeContract(raw);
  if (!contract) return null;
  try {
    estimateBrokerDerivativeDraft(raw);
    return Object.freeze({
      ...contract,
      metadataRetrievedAt: raw.metadataRetrievedAt,
      direction: raw.direction,
      lots: raw.lots,
      entry: raw.entry,
      stop: raw.stop,
      target: raw.target,
      fees: raw.fees,
      slippagePerUnit: raw.slippagePerUnit,
      note: raw.note
    });
  } catch {
    return null;
  }
}

export function readBrokerDerivativeDrafts(): BrokerDerivativeDraft[] {
  const raw = sessionStorage.getItem(storageKey);
  if (!raw || raw.length > 128000) return [];
  let values: unknown;
  try { values = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(values)) return [];
  const drafts = values
    .slice(0, limit)
    .map(readDraft)
    .filter((draft): draft is BrokerDerivativeDraft => draft !== null);
  return [...new Map(drafts.map(draft => [brokerDerivativeDraftKey(draft), draft])).values()];
}

export function saveBrokerDerivativeDraft(
  draft: BrokerDerivativeDraft,
  nowMs = Date.now()
): BrokerDerivativeDraft[] {
  const valid = readDraft(draft);
  if (!valid) throw new TypeError("Invalid broker derivative paper draft.");
  if (brokerDerivativeContractExpired(valid.expiry, nowMs)) {
    throw new RangeError("Expired derivative contract cannot be saved as a new paper hypothesis.");
  }
  const key = brokerDerivativeDraftKey(valid);
  const others = readBrokerDerivativeDrafts().filter(item => brokerDerivativeDraftKey(item) !== key);
  if (others.length >= limit) throw new RangeError("Session derivative draft limit reached.");
  const drafts = [valid, ...others];
  sessionStorage.setItem(storageKey, JSON.stringify(drafts));
  return drafts;
}

export function removeBrokerDerivativeDraft(key: string): BrokerDerivativeDraft[] {
  const drafts = readBrokerDerivativeDrafts().filter(draft => brokerDerivativeDraftKey(draft) !== key);
  sessionStorage.setItem(storageKey, JSON.stringify(drafts));
  return drafts;
}

/** Portable hypothetical derivative inputs plus provider metadata snapshots; never broker fills or account performance. */
export function exportBrokerDerivativeDrafts(): string {
  return JSON.stringify({
    format: "nivedge-broker-derivative-paper-drafts",
    version: 1,
    drafts: readBrokerDerivativeDrafts()
  }, null, 2);
}

export function parseBrokerDerivativeDraftBackup(raw: string): BrokerDerivativeDraft[] {
  if (new TextEncoder().encode(raw).byteLength > brokerDerivativeDraftBackupMaxBytes) {
    throw new RangeError("Backup is too large.");
  }
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new TypeError("Invalid backup.");
  const envelope = data as Record<string, unknown>;
  if (Object.keys(envelope).sort().join(",") !== "drafts,format,version" ||
      envelope.format !== "nivedge-broker-derivative-paper-drafts" ||
      envelope.version !== 1 ||
      !Array.isArray(envelope.drafts) ||
      envelope.drafts.length > limit) {
    throw new TypeError("Unsupported backup.");
  }
  const drafts = envelope.drafts.map(readDraft);
  if (drafts.some(draft => draft === null)) {
    throw new TypeError("Backup contains an invalid derivative paper plan.");
  }
  const valid = drafts as BrokerDerivativeDraft[];
  if (new Set(valid.map(brokerDerivativeDraftKey)).size !== valid.length) {
    throw new TypeError("Backup contains duplicate derivative contracts.");
  }
  return valid;
}

export function importBrokerDerivativeDrafts(raw: string) {
  const incoming = parseBrokerDerivativeDraftBackup(raw);
  const current = readBrokerDerivativeDrafts();
  const keys = new Set(current.map(brokerDerivativeDraftKey));
  const additions = incoming.filter(draft => !keys.has(brokerDerivativeDraftKey(draft)));
  if (current.length + additions.length > limit) {
    throw new RangeError("A tab can contain at most 30 derivative drafts. Remove drafts before restoring this backup.");
  }
  if (additions.length === 0) return { drafts: current, added: 0, skipped: incoming.length };
  const drafts = [...additions, ...current];
  sessionStorage.setItem(storageKey, JSON.stringify(drafts));
  return { drafts, added: additions.length, skipped: incoming.length - additions.length };
}
