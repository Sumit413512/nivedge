import { requireIso8601Timestamp } from "../../domain/validation";
import { isPaperUuid } from "./development-api";
import { paperFollowStatuses, type PaperFollowStatus } from "../../domain/paper-follow";

export const developmentHistoryPageSize = 20;
export interface PaperHistoryCursor { readonly createdAt: string; readonly requestId: string }
export interface DevelopmentPaperSummary {
  readonly userId: string;
  readonly requestId: string;
  readonly status: PaperFollowStatus;
  readonly symbol: string;
  readonly market: string;
  readonly side: "buy" | "sell";
  readonly quantity: number;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly revision: number;
  readonly journalRevision: number;
  readonly noteCount: number;
  readonly cursorCreatedAt: string;
}
export interface DevelopmentPaperHistory { readonly items: readonly DevelopmentPaperSummary[]; readonly nextCursor: string | null }
export function parseDevelopmentPaperHistoryResponse(value: unknown, userId: string, before: PaperHistoryCursor | null = null): DevelopmentPaperHistory {
  if (!object(value) || Object.keys(value).length !== 2 || (value.nextCursor !== null && typeof value.nextCursor !== "string")) throw new TypeError("Invalid history response");
  return validateDevelopmentPaperHistory({ status: "ok", items: value.items, next: value.nextCursor === null ? null : decodePaperHistoryCursor(value.nextCursor) }, userId, before);
}
function object(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === "object" && !Array.isArray(value); }
function cursor(value: unknown): PaperHistoryCursor {
  if (!object(value) || Object.keys(value).length !== 2 || !isPaperUuid(value.requestId) ||
    typeof value.createdAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value.createdAt)) throw new TypeError("Invalid history cursor");
  requireIso8601Timestamp(value.createdAt, "cursor createdAt");
  return { createdAt: value.createdAt, requestId: value.requestId.toLowerCase() };
}
export function encodePaperHistoryCursor(value: PaperHistoryCursor): string {
  return btoa(JSON.stringify(cursor(value))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
export function decodePaperHistoryCursor(value: string): PaperHistoryCursor {
  if (typeof value !== "string" || value.length > 256 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new TypeError("Invalid history cursor");
  let decoded: unknown;
  try { decoded = JSON.parse(atob(value.replaceAll("-", "+").replaceAll("_", "/"))); } catch { throw new TypeError("Invalid history cursor"); }
  const result = cursor(decoded);
  if (encodePaperHistoryCursor(result) !== value) throw new TypeError("Noncanonical history cursor");
  return result;
}
function positive(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value > 0; }
function older(left: PaperHistoryCursor, right: PaperHistoryCursor): boolean {
  return left.createdAt < right.createdAt || (left.createdAt === right.createdAt && left.requestId < right.requestId);
}
export function validateDevelopmentPaperHistory(value: unknown, userId: string, before: PaperHistoryCursor | null = null): DevelopmentPaperHistory {
  if (!object(value) || value.status !== "ok" || !Array.isArray(value.items) || value.items.length > developmentHistoryPageSize) throw new TypeError("Invalid paper history");
  let previous = before;
  const seen = new Set<string>();
  const items = value.items.map((item: unknown): DevelopmentPaperSummary => {
    if (!object(item) || item.userId !== userId || !isPaperUuid(item.requestId) || !(paperFollowStatuses as readonly string[]).includes(item.status as string) ||
      typeof item.symbol !== "string" || !item.symbol.trim() || item.symbol.length > 32768 || typeof item.market !== "string" || !["NSE", "BSE", "NFO", "BFO", "MCX", "CDS", "OTHER"].includes(item.market) ||
      !["buy", "sell"].includes(item.side as string) || !positive(item.quantity) || !positive(item.revision) || !positive(item.journalRevision) ||
      typeof item.noteCount !== "number" || !Number.isSafeInteger(item.noteCount) || item.noteCount < 0 ||
      typeof item.createdAt !== "string" || typeof item.expiresAt !== "string") throw new TypeError("Invalid paper history item");
    requireIso8601Timestamp(item.createdAt, "createdAt"); requireIso8601Timestamp(item.expiresAt, "expiresAt");
    const key = cursor({ createdAt: item.cursorCreatedAt, requestId: item.requestId });
    if (seen.has(key.requestId) || (previous && !older(key, previous))) throw new TypeError("Unordered paper history");
    seen.add(key.requestId); previous = key;
    return { userId, requestId: key.requestId, status: item.status as DevelopmentPaperSummary["status"], symbol: item.symbol, market: item.market,
      side: item.side as "buy" | "sell", quantity: item.quantity, revision: item.revision, journalRevision: item.journalRevision, noteCount: item.noteCount,
      createdAt: item.createdAt, expiresAt: item.expiresAt, cursorCreatedAt: key.createdAt };
  });
  let nextCursor: string | null = null;
  if (value.next !== null) {
    const next = cursor(value.next);
    const last = items.at(-1);
    if (!last || items.length !== developmentHistoryPageSize || next.createdAt !== last.cursorCreatedAt || next.requestId !== last.requestId) throw new TypeError("Invalid next history cursor");
    nextCursor = encodePaperHistoryCursor(next);
  }
  return { items, nextCursor };
}
