import { requireNonEmptyText } from "../../domain/validation";
import { validatePaperTradeContextForRequest } from "../../domain/paper-trade-context";
import { createPaperSetupSnapshot } from "../../domain/paper-setup-snapshot";
import type { PaperFollowRequest } from "../../domain/paper-follow";
import { validatePaperTradingState } from "./aggregate";
import type { PaperTradingAggregate, PaperTradingMutationReceipt } from "./repository";
import type { PaperJournalAggregate, PaperJournalMutationReceipt } from "./journal-repository";

export const paperStorageVersion = "paper-storage-v1";
export const paperStorageMaxBytes = 1_048_576;

export interface PaperStorageScope {
  readonly userId: string;
  readonly requestId: string;
}

export interface PaperJournalStorageScope extends PaperStorageScope {
  /** The independently loaded, owner-verified canonical request. */
  readonly request: PaperFollowRequest;
}

export interface PaperReceiptStorageScope extends PaperStorageScope {
  readonly mutationId: string;
}

type RecordKind = "trading_aggregate" | "journal_aggregate" |
  "trading_receipt" | "journal_receipt";

function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Paper storage record must be an object.");
  }
  const result = value as Record<string, unknown>;
  if (Object.keys(result).length !== keys.length ||
      keys.some((key) => !Object.hasOwn(result, key))) {
    throw new TypeError("Paper storage record has unexpected or missing fields.");
  }
  return result;
}

function revision(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new TypeError("Paper storage revision must be a positive safe integer.");
  }
  return value;
}

function requireScope(actualUser: string, actualRequest: string, scope: PaperStorageScope): void {
  const userId = requireNonEmptyText(scope.userId, "scope userId");
  const requestId = requireNonEmptyText(scope.requestId, "scope requestId");
  if (actualUser !== userId || actualRequest !== requestId) {
    throw new TypeError("Paper storage record is outside the requested owner/request scope.");
  }
}

function trading(value: unknown, scope: PaperStorageScope): PaperTradingAggregate {
  const input = record(value, ["request", "position", "revision"]);
  const state = validatePaperTradingState(
    input.request as PaperTradingAggregate["request"],
    input.position as PaperTradingAggregate["position"]
  );
  requireScope(state.request.userId, state.request.id, scope);
  return { ...state, revision: revision(input.revision) };
}

function journal(value: unknown, scope: PaperJournalStorageScope): PaperJournalAggregate {
  requireScope(scope.request.userId, scope.request.id, scope);
  const input = record(value, ["context", "revision"]);
  const context = input.context as PaperJournalAggregate["context"];
  // Context validation alone does not reconstruct/validate a persisted snapshot.
  // Rebuild it before comparing against the independently loaded request.
  const snapshot = createPaperSetupSnapshot(context.setupSnapshot);
  const validated = validatePaperTradeContextForRequest(
    { ...context, setupSnapshot: snapshot }, scope.request
  );
  requireScope(validated.userId, validated.paperFollowRequestId, scope);
  return { context: validated, revision: revision(input.revision) };
}

function receipt<T>(
  value: unknown,
  scope: PaperReceiptStorageScope,
  aggregate: (value: unknown) => T
): { userId: string; requestId: string; mutationId: string; operationFingerprint: string; aggregate: T } {
  const input = record(value, ["userId", "requestId", "mutationId", "operationFingerprint", "aggregate"]);
  const userId = requireNonEmptyText(input.userId as string, "receipt userId");
  const requestId = requireNonEmptyText(input.requestId as string, "receipt requestId");
  const mutationId = requireNonEmptyText(input.mutationId as string, "receipt mutationId");
  requireScope(userId, requestId, scope);
  if (mutationId !== requireNonEmptyText(scope.mutationId, "scope mutationId")) {
    throw new TypeError("Paper storage receipt is outside the requested mutation scope.");
  }
  return {
    userId, requestId, mutationId,
    operationFingerprint: requireNonEmptyText(input.operationFingerprint as string, "operationFingerprint"),
    aggregate: aggregate(input.aggregate)
  };
}

function requireSize(serialized: string): void {
  if (new TextEncoder().encode(serialized).byteLength > paperStorageMaxBytes) {
    throw new TypeError("Paper storage record exceeds the UTF-8 byte limit.");
  }
}

function encode(kind: RecordKind, value: unknown): string {
  const serialized = JSON.stringify({ version: paperStorageVersion, kind, value });
  requireSize(serialized);
  return serialized;
}

function decode(serialized: string, kind: RecordKind): unknown {
  if (typeof serialized !== "string") throw new TypeError("Paper storage input must be JSON text.");
  requireSize(serialized);
  let parsed: unknown;
  try { parsed = JSON.parse(serialized); }
  catch { throw new TypeError("Paper storage input must be valid JSON."); }
  const envelope = record(parsed, ["version", "kind", "value"]);
  if (envelope.version !== paperStorageVersion || envelope.kind !== kind) {
    throw new TypeError("Unsupported paper storage version or record kind.");
  }
  return envelope.value;
}

/** Pure storage boundary. It does not authorize a caller or perform database I/O. */
export function encodePaperTradingAggregate(value: PaperTradingAggregate, scope: PaperStorageScope): string {
  return encode("trading_aggregate", trading(value, scope));
}

export function decodePaperTradingAggregate(serialized: string, scope: PaperStorageScope): PaperTradingAggregate {
  return trading(decode(serialized, "trading_aggregate"), scope);
}

export function encodePaperJournalAggregate(value: PaperJournalAggregate, scope: PaperJournalStorageScope): string {
  return encode("journal_aggregate", journal(value, scope));
}

export function decodePaperJournalAggregate(serialized: string, scope: PaperJournalStorageScope): PaperJournalAggregate {
  return journal(decode(serialized, "journal_aggregate"), scope);
}

export function encodePaperTradingReceipt(value: PaperTradingMutationReceipt, scope: PaperReceiptStorageScope): string {
  return encode("trading_receipt", receipt(value, scope, (input) => trading(input, scope)));
}

export function decodePaperTradingReceipt(serialized: string, scope: PaperReceiptStorageScope): PaperTradingMutationReceipt {
  return receipt(decode(serialized, "trading_receipt"), scope, (input) => trading(input, scope));
}

export function encodePaperJournalReceipt(value: PaperJournalMutationReceipt, scope: PaperJournalStorageScope & PaperReceiptStorageScope): string {
  return encode("journal_receipt", receipt(value, scope, (input) => journal(input, scope)));
}

export function decodePaperJournalReceipt(serialized: string, scope: PaperJournalStorageScope & PaperReceiptStorageScope): PaperJournalMutationReceipt {
  return receipt(decode(serialized, "journal_receipt"), scope, (input) => journal(input, scope));
}
