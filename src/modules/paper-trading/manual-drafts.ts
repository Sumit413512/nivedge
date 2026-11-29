import { calculatePaperPlan, type PaperTradeDirection } from "../../domain/paper-trading";
import { readUnderlying, readExpiry, readOptionSide, type OptionSide } from "../options/instrument-context";

export type ManualDraft = {
  symbol: string;
  expiry?: string;
  strike?: number;
  optionSide?: OptionSide;
  direction: PaperTradeDirection;
  quantity: number;
  entry: number;
  stop: number;
  target: number | null;
  fees: number;
  slippage: number;
  note: string;
};

const storageKey = "nivedge.manual-paper-drafts.v1";
const limit = 30;
export const manualDraftBackupMaxBytes = 128000;
const fields = new Set(["symbol", "expiry", "strike", "optionSide", "direction", "quantity", "entry", "stop", "target", "fees", "slippage", "note"]);

export function draftKey({ symbol, expiry, strike, optionSide }: Pick<ManualDraft, "symbol" | "expiry" | "strike" | "optionSide">) {
  return JSON.stringify([symbol, expiry ?? null, strike ?? null, optionSide ?? null]);
}

export function estimateManualDraft(draft: ManualDraft) {
  const plan = calculatePaperPlan({
    direction: draft.direction, quantity: draft.quantity, intendedEntry: draft.entry,
    stopLoss: draft.stop, target: draft.target
  });
  if (![draft.fees, draft.slippage].every(value => Number.isFinite(value) && value >= 0)) {
    throw new RangeError("Invalid costs");
  }
  const costs = draft.fees + draft.slippage * draft.quantity;
  const risk = plan.riskAmount + costs;
  const reward = plan.rewardAmount === null ? null : plan.rewardAmount - costs;
  if (![risk, reward ?? 0, costs].every(Number.isFinite)) throw new RangeError("Invalid estimate");
  return { risk, reward, costs };
}

function readDraft(value: unknown): ManualDraft | null {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !fields.has(key))) return null;
  const draft = value as ManualDraft;
  if (!readUnderlying(draft.symbol) ||
      (draft.expiry !== undefined && !readExpiry(draft.expiry)) ||
      (draft.strike !== undefined && (!draft.expiry || !Number.isFinite(draft.strike) || draft.strike <= 0)) ||
      (draft.optionSide !== undefined && (!draft.expiry || !draft.strike || !readOptionSide(draft.optionSide))) ||
      typeof draft.note !== "string" || draft.note.length > 500) return null;
  try { estimateManualDraft(draft); return draft; } catch { return null; }
}

export function readManualDrafts(): ManualDraft[] {
  const raw = sessionStorage.getItem(storageKey);
  if (!raw || raw.length > 60000) return [];
  let values: unknown;
  try { values = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(values)) return [];
  const drafts = values.slice(0, limit).map(readDraft).filter((draft): draft is ManualDraft => draft !== null);
  return [...new Map(drafts.map(draft => [draftKey(draft), draft])).values()];
}

export function saveManualDraft(draft: ManualDraft) {
  if (!readDraft(draft)) throw new TypeError("Invalid draft");
  const others = readManualDrafts().filter(item => draftKey(item) !== draftKey(draft));
  if (others.length >= limit) throw new RangeError("Session draft limit reached");
  sessionStorage.setItem(storageKey, JSON.stringify([draft, ...others]));
}

export function removeManualDraft(key: string) {
  const remaining = readManualDrafts().filter(draft => draftKey(draft) !== key);
  sessionStorage.setItem(storageKey, JSON.stringify(remaining));
  return remaining;
}

/** Portable hypothetical inputs, never fills or verified performance records. */
export function exportManualDrafts(): string {
  return JSON.stringify({ format: "nivedge-paper-drafts", version: 1, drafts: readManualDrafts() }, null, 2);
}

export function parseManualDraftBackup(raw: string): ManualDraft[] {
  if (new TextEncoder().encode(raw).byteLength > manualDraftBackupMaxBytes) throw new RangeError("Backup is too large.");
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new TypeError("Invalid backup.");
  const envelope = data as Record<string, unknown>;
  if (Object.keys(envelope).sort().join(",") !== "drafts,format,version" ||
      envelope.format !== "nivedge-paper-drafts" || envelope.version !== 1 ||
      !Array.isArray(envelope.drafts) || envelope.drafts.length > limit) throw new TypeError("Unsupported backup.");
  const drafts = envelope.drafts.map(readDraft);
  if (drafts.some(draft => draft === null)) throw new TypeError("Backup contains an invalid paper plan.");
  const valid = drafts as ManualDraft[];
  if (new Set(valid.map(draftKey)).size !== valid.length) throw new TypeError("Backup contains duplicate instruments.");
  return valid;
}

export function importManualDrafts(raw: string) {
  const incoming = parseManualDraftBackup(raw);
  const current = readManualDrafts();
  const keys = new Set(current.map(draftKey));
  const additions = incoming.filter(draft => !keys.has(draftKey(draft)));
  if (current.length + additions.length > limit) throw new RangeError("A tab can contain at most 30 drafts. Remove drafts before restoring this backup.");
  const drafts = [...current, ...additions];
  if (additions.length) sessionStorage.setItem(storageKey, JSON.stringify(drafts));
  return { drafts, added: additions.length, skipped: incoming.length - additions.length };
}

