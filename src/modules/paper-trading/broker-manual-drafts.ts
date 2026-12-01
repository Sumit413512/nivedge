import { calculatePaperPlan, type PaperTradeDirection } from "../../domain/paper-trading";
import {
  brokerChartSupported,
  readBrokerWorkflowInstrument,
  type BrokerWorkflowInstrument
} from "../brokers/workflow-context";

export interface BrokerManualDraft {
  readonly exchange: BrokerWorkflowInstrument["exchange"];
  readonly symbol: string;
  readonly direction: PaperTradeDirection;
  readonly quantity: number;
  readonly entry: number;
  readonly stop: number;
  readonly target: number | null;
  readonly fees: number;
  readonly slippage: number;
  readonly note: string;
}

const storageKey = "nivedge.broker-manual-paper-drafts.v1";
const limit = 30;
export const brokerManualDraftBackupMaxBytes = 128000;
const fields = new Set([
  "exchange", "symbol", "direction", "quantity", "entry", "stop",
  "target", "fees", "slippage", "note"
]);

export function brokerManualDraftSupported(instrument: BrokerWorkflowInstrument): boolean {
  return brokerChartSupported(instrument);
}

export function brokerManualDraftKey(
  draft: Pick<BrokerManualDraft, "exchange" | "symbol">
): string {
  return draft.exchange + ":" + draft.symbol;
}

export function estimateBrokerManualDraft(draft: BrokerManualDraft) {
  const plan = calculatePaperPlan({
    direction: draft.direction,
    quantity: draft.quantity,
    intendedEntry: draft.entry,
    stopLoss: draft.stop,
    target: draft.target
  });
  if (![draft.fees, draft.slippage].every(value => Number.isFinite(value) && value >= 0)) {
    throw new RangeError("Invalid costs");
  }
  const costs = draft.fees + draft.slippage * draft.quantity;
  const risk = plan.riskAmount + costs;
  const reward = plan.rewardAmount === null ? null : plan.rewardAmount - costs;
  if (![risk, reward ?? 0, costs].every(Number.isFinite)) throw new RangeError("Invalid estimate");
  return { risk, reward, costs, notional: plan.notional };
}

function readDraft(value: unknown): BrokerManualDraft | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== fields.size || keys.some(key => !fields.has(key))) return null;
  const draft = value as BrokerManualDraft;
  const instrument = readBrokerWorkflowInstrument(draft.exchange + ":" + draft.symbol);
  if (!instrument || !brokerManualDraftSupported(instrument) ||
      typeof draft.note !== "string" || draft.note.length > 500) return null;
  try {
    estimateBrokerManualDraft(draft);
    return {
      exchange: instrument.exchange,
      symbol: instrument.symbol,
      direction: draft.direction,
      quantity: draft.quantity,
      entry: draft.entry,
      stop: draft.stop,
      target: draft.target,
      fees: draft.fees,
      slippage: draft.slippage,
      note: draft.note
    };
  } catch {
    return null;
  }
}

export function readBrokerManualDrafts(): BrokerManualDraft[] {
  const raw = sessionStorage.getItem(storageKey);
  if (!raw || raw.length > 60000) return [];
  let values: unknown;
  try { values = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(values)) return [];
  const drafts = values
    .slice(0, limit)
    .map(readDraft)
    .filter((draft): draft is BrokerManualDraft => draft !== null);
  return [...new Map(drafts.map(draft => [brokerManualDraftKey(draft), draft])).values()];
}

export function saveBrokerManualDraft(draft: BrokerManualDraft): BrokerManualDraft[] {
  const valid = readDraft(draft);
  if (!valid) throw new TypeError("Invalid broker paper draft");
  const others = readBrokerManualDrafts().filter(item => brokerManualDraftKey(item) !== brokerManualDraftKey(valid));
  if (others.length >= limit) throw new RangeError("Session broker draft limit reached");
  const drafts = [valid, ...others];
  sessionStorage.setItem(storageKey, JSON.stringify(drafts));
  return drafts;
}

export function removeBrokerManualDraft(key: string): BrokerManualDraft[] {
  const remaining = readBrokerManualDrafts().filter(draft => brokerManualDraftKey(draft) !== key);
  sessionStorage.setItem(storageKey, JSON.stringify(remaining));
  return remaining;
}

/** Portable hypothetical broker-linked inputs, never fills or verified account performance. */
export function exportBrokerManualDrafts(): string {
  return JSON.stringify({
    format: "nivedge-broker-paper-drafts",
    version: 1,
    drafts: readBrokerManualDrafts()
  }, null, 2);
}

export function parseBrokerManualDraftBackup(raw: string): BrokerManualDraft[] {
  if (new TextEncoder().encode(raw).byteLength > brokerManualDraftBackupMaxBytes) {
    throw new RangeError("Backup is too large.");
  }
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new TypeError("Invalid backup.");
  const envelope = data as Record<string, unknown>;
  if (Object.keys(envelope).sort().join(",") !== "drafts,format,version" ||
      envelope.format !== "nivedge-broker-paper-drafts" ||
      envelope.version !== 1 ||
      !Array.isArray(envelope.drafts) ||
      envelope.drafts.length > limit) {
    throw new TypeError("Unsupported backup.");
  }
  const drafts = envelope.drafts.map(readDraft);
  if (drafts.some(draft => draft === null)) {
    throw new TypeError("Backup contains an invalid broker paper plan.");
  }
  const valid = drafts as BrokerManualDraft[];
  if (new Set(valid.map(brokerManualDraftKey)).size !== valid.length) {
    throw new TypeError("Backup contains duplicate broker instruments.");
  }
  return valid;
}

export function importBrokerManualDrafts(raw: string) {
  const incoming = parseBrokerManualDraftBackup(raw);
  const current = readBrokerManualDrafts();
  const keys = new Set(current.map(brokerManualDraftKey));
  const additions = incoming.filter(draft => !keys.has(brokerManualDraftKey(draft)));
  if (current.length + additions.length > limit) {
    throw new RangeError("A tab can contain at most 30 broker drafts. Remove drafts before restoring this backup.");
  }
  const drafts = [...current, ...additions];
  if (additions.length) sessionStorage.setItem(storageKey, JSON.stringify(drafts));
  return { drafts, added: additions.length, skipped: incoming.length - additions.length };
}
