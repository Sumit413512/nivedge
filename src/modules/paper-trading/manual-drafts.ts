import { calculatePaperPlan, type PaperTradeDirection } from "@/domain/paper-trading";
import { readUnderlying, readExpiry } from "@/modules/options/instrument-context";

export type ManualDraft = {
  symbol: string;
  expiry?: string;
  strike?: number;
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

export function draftKey({ symbol, expiry, strike }: Pick<ManualDraft, "symbol" | "expiry" | "strike">) {
  return JSON.stringify([symbol, expiry ?? null, strike ?? null]);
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
  if (!value || typeof value !== "object") return null;
  const draft = value as ManualDraft;
  if (!readUnderlying(draft.symbol) ||
      (draft.expiry !== undefined && !readExpiry(draft.expiry)) ||
      (draft.strike !== undefined && (!draft.expiry || !Number.isFinite(draft.strike) || draft.strike <= 0)) ||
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
