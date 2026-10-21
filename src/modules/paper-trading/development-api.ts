import { requireIso8601Timestamp } from "../../domain/validation";
import { decodePaperTradingAggregate, decodePaperJournalAggregate, paperStorageVersion } from "./storage-codec";
import type { PaperTradingAggregate } from "./repository";
import type { PaperJournalAggregate } from "./journal-repository";

export const developmentPaperBodyLimit = 32768;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isPaperUuid(value: unknown): value is string { return typeof value === "string" && uuid.test(value); }
type Details = Record<string, string | number>;
export interface DevelopmentPaperCommand {
  operation: "create" | "cancel" | "expire" | "append_note" | "prepare" | "open" | "close";
  requestId: string;
  mutationId: string;
  expectedRevision: number | null;
  details: Details;
}
function object(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === "object" && !Array.isArray(value); }
function keys(value: Record<string, unknown>, required: string[], optional: string[] = []): boolean {
  return required.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}
export function parseDevelopmentPaperCommand(input: unknown): DevelopmentPaperCommand | null {
  if (!object(input) || !keys(input, ["operation", "requestId", "mutationId", "expectedRevision", "details"]) ||
    !isPaperUuid(input.requestId) || !isPaperUuid(input.mutationId) || !object(input.details)) return null;
  const details = input.details;
  if (input.operation === "create") {
    if (input.expectedRevision !== null || !keys(details, ["sourceVersionId", "side", "quantity", "expiresAt"], ["limitPrice"]) ||
      !isPaperUuid(details.sourceVersionId) || !["buy", "sell"].includes(details.side as string) ||
      typeof details.quantity !== "number" || !Number.isSafeInteger(details.quantity) || details.quantity < 1 || details.quantity > 1_000_000 ||
      typeof details.expiresAt !== "string") return null;
    try { requireIso8601Timestamp(details.expiresAt, "expiresAt"); } catch { return null; }
    if (Object.hasOwn(details, "limitPrice") && (typeof details.limitPrice !== "number" || !Number.isFinite(details.limitPrice) || details.limitPrice <= 0 || details.limitPrice > 1_000_000_000)) return null;
  } else {
    if (!["cancel", "expire", "append_note", "prepare", "open", "close"].includes(input.operation as string) || typeof input.expectedRevision !== "number" ||
      !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1 || input.expectedRevision >= Number.MAX_SAFE_INTEGER) return null;
    if (input.operation === "append_note") {
      if (!keys(details, ["id", "kind", "note"]) || typeof details.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(details.id) ||
        !["plan_note", "management_note", "review_note"].includes(details.kind as string) || typeof details.note !== "string" ||
        !details.note.trim() || new TextEncoder().encode(details.note.trim()).byteLength > 4000) return null;
      return { operation: "append_note", expectedRevision: input.expectedRevision, requestId: input.requestId.toLowerCase(), mutationId: input.mutationId.toLowerCase(), details: { id: details.id, kind: details.kind as string, note: details.note.trim() } };
    }
    if (input.operation === "open") {
      if (!keys(details, ["stopLoss"], ["target"]) || ![details.stopLoss, ...(Object.hasOwn(details, "target") ? [details.target] : [])].every(value => typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 1_000_000_000)) return null;
    } else if (!keys(details, [])) return null;
  }
  // Snapshot values now; a later await cannot change the planned operation.
  const normalized = structuredClone(input) as unknown as DevelopmentPaperCommand;
  normalized.requestId = normalized.requestId.toLowerCase();
  normalized.mutationId = normalized.mutationId.toLowerCase();
  if (normalized.operation === "create") normalized.details.sourceVersionId = (normalized.details.sourceVersionId as string).toLowerCase();
  return normalized;
}

export function validateDevelopmentPaperResult(value: unknown, userId: string, requestId: string):
  { status: string; trading?: PaperTradingAggregate; journal?: PaperJournalAggregate; currentRevision?: number | null } {
  if (!object(value) || typeof value.status !== "string") throw new TypeError("Invalid paper result");
  if (["ok", "applied", "already_applied"].includes(value.status)) {
    const scope = { userId, requestId };
    const trading = decodePaperTradingAggregate(JSON.stringify({ version: paperStorageVersion, kind: "trading_aggregate", value: value.trading }), scope);
    const journal = decodePaperJournalAggregate(JSON.stringify({ version: paperStorageVersion, kind: "journal_aggregate", value: value.journal }), { ...scope, request: trading.request });
    return { status: value.status, trading, journal };
  }
  if (["not_found", "source_unavailable", "mutation_mismatch", "invalid_transition", "fill_unavailable", "waiting"].includes(value.status)) return { status: value.status };
  if (value.status === "conflict" && (value.currentRevision === null || (typeof value.currentRevision === "number" && Number.isSafeInteger(value.currentRevision) && value.currentRevision > 0))) return { status: "conflict", currentRevision: value.currentRevision };
  throw new TypeError("Invalid paper result status");
}
