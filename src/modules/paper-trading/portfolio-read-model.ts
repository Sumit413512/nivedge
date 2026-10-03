import {
  createPaperMarkEvidence,
  markPaperPosition,
  type PaperExitReason,
  type PaperExitTrigger,
  type PaperMarkEvidence,
  type PaperTradeDirection
} from "../../domain/paper-trading";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import { validatePaperTradingState } from "./aggregate";
import type { PaperTradingAggregate } from "./repository";

export type PaperPortfolioMarkStatus =
  | "fresh"
  | "missing"
  | "stale";

export interface PaperPortfolioReadInput {
  readonly userId: string;
  readonly aggregates: readonly PaperTradingAggregate[];
  readonly marks: readonly PaperMarkEvidence[];
  readonly asOf: string;
  readonly maxMarkAgeSeconds: number;
}

export interface PaperPortfolioOpenTrade {
  readonly requestId: string;
  readonly opportunityVersionId: string;
  readonly positionId: string;
  readonly revision: number;
  readonly symbol: string;
  readonly market: string;
  readonly direction: PaperTradeDirection;
  readonly quantity: number;
  readonly entryPrice: number;
  readonly openedAt: string;
  readonly stopLoss: number;
  readonly target: number | null;
  readonly markStatus: PaperPortfolioMarkStatus;
  readonly markPrice: number | null;
  readonly markedAt: string | null;
  readonly unrealizedPnl: number | null;
  readonly unrealizedReturnPct: number | null;
  readonly exitTrigger: PaperExitTrigger | null;
}

export interface PaperPortfolioClosedTrade {
  readonly requestId: string;
  readonly opportunityVersionId: string;
  readonly positionId: string;
  readonly revision: number;
  readonly symbol: string;
  readonly market: string;
  readonly direction: PaperTradeDirection;
  readonly quantity: number;
  readonly entryPrice: number;
  readonly openedAt: string;
  readonly stopLoss: number;
  readonly target: number | null;
  readonly exitPrice: number;
  readonly closedAt: string;
  readonly exitReason: PaperExitReason;
  readonly realizedPnl: number;
  readonly realizedReturnPct: number;
}

export interface PaperPortfolioPendingRequest {
  readonly requestId: string;
  readonly opportunityVersionId: string;
  readonly revision: number;
  readonly symbol: string;
  readonly market: string;
  readonly quantity: number;
  readonly status: "draft" | "awaiting_market_data";
  readonly createdAt: string;
  readonly expiresAt: string;
}

export interface PaperPortfolioTerminalRequest {
  readonly requestId: string;
  readonly opportunityVersionId: string;
  readonly revision: number;
  readonly symbol: string;
  readonly market: string;
  readonly quantity: number;
  readonly status: "cancelled" | "expired";
  readonly terminalAt: string;
}

export interface PaperPortfolioSummary {
  readonly openTrades: number;
  readonly closedTrades: number;
  readonly pendingRequests: number;
  readonly cancelledRequests: number;
  readonly expiredRequests: number;
  readonly freshOpenTrades: number;
  readonly staleOpenTrades: number;
  readonly missingMarkOpenTrades: number;
  readonly realizedPnl: number;
  /**
   * null means at least one open trade lacks a fresh mark.
   * Zero is returned only when there are no open trades.
   */
  readonly unrealizedPnl: number | null;
  /**
   * null whenever unrealizedPnl is unavailable.
   */
  readonly totalPnl: number | null;
}

export interface PaperPortfolioReadModel {
  readonly userId: string;
  readonly asOf: string;
  readonly maxMarkAgeSeconds: number;
  readonly summary: PaperPortfolioSummary;
  readonly openTrades: readonly PaperPortfolioOpenTrade[];
  readonly closedTrades: readonly PaperPortfolioClosedTrade[];
  readonly pendingRequests: readonly PaperPortfolioPendingRequest[];
  readonly terminalRequests: readonly PaperPortfolioTerminalRequest[];
}

function requireRevision(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      "Paper trading aggregate revision must be a positive safe integer."
    );
  }
  return value;
}

function requireMaxMarkAgeSeconds(value: number): number {
  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    !Number.isSafeInteger(value * 1000)
  ) {
    throw new TypeError(
      "maxMarkAgeSeconds must be a positive safe integer that can be converted to milliseconds safely."
    );
  }
  return value;
}

function requireNotAfter(
  value: string,
  asOfMs: number,
  name: string
): void {
  if (iso8601TimestampMs(value, name) > asOfMs) {
    throw new TypeError(
      `${name} cannot be later than the portfolio asOf timestamp.`
    );
  }
}

function numberOrThrow(
  value: number | undefined,
  name: string
): number {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number.`);
  }
  return value!;
}

function addFinite(
  total: number,
  value: number,
  name: string
): number {
  const next = total + value;
  if (!Number.isFinite(next)) {
    throw new TypeError(`${name} must remain finite.`);
  }
  return next;
}

function terminalAtFor(
  status: "cancelled" | "expired",
  cancelledAt: string | undefined,
  expiredAt: string | undefined
): string {
  if (status === "cancelled") {
    if (cancelledAt === undefined) {
      throw new TypeError(
        "Cancelled paper request requires cancelledAt."
      );
    }
    return cancelledAt;
  }

  if (expiredAt === undefined) {
    throw new TypeError(
      "Expired paper request requires expiredAt."
    );
  }
  return expiredAt;
}

function newestFirst(
  left: { readonly requestId: string; readonly sortAt: string },
  right: { readonly requestId: string; readonly sortAt: string }
): number {
  const timeCompare =
    iso8601TimestampMs(right.sortAt, "right.sortAt") -
    iso8601TimestampMs(left.sortAt, "left.sortAt");
  return timeCompare !== 0
    ? timeCompare
    : left.requestId.localeCompare(right.requestId);
}

export function buildPaperPortfolioReadModel(
  input: PaperPortfolioReadInput
): PaperPortfolioReadModel {
  const userId = requireNonEmptyText(input.userId, "userId");
  const asOf = requireIso8601Timestamp(input.asOf, "asOf");
  const asOfMs = iso8601TimestampMs(asOf, "asOf");
  const maxMarkAgeSeconds = requireMaxMarkAgeSeconds(
    input.maxMarkAgeSeconds
  );
  const maxMarkAgeMs = maxMarkAgeSeconds * 1000;

  const marksByPositionId = new Map<string, PaperMarkEvidence>();
  for (const markInput of input.marks) {
    const mark = createPaperMarkEvidence(markInput);
    if (marksByPositionId.has(mark.positionId)) {
      throw new TypeError(
        `Duplicate paper mark supplied for positionId=${mark.positionId}.`
      );
    }
    if (iso8601TimestampMs(mark.markedAt, "mark.markedAt") > asOfMs) {
      throw new TypeError(
        "Paper mark cannot be later than the portfolio asOf timestamp."
      );
    }
    marksByPositionId.set(mark.positionId, mark);
  }

  const usedMarkIds = new Set<string>();
  const openRows: Array<PaperPortfolioOpenTrade & { sortAt: string }> = [];
  const closedRows: Array<PaperPortfolioClosedTrade & { sortAt: string }> = [];
  const pendingRows: Array<PaperPortfolioPendingRequest & { sortAt: string }> = [];
  const terminalRows: Array<PaperPortfolioTerminalRequest & { sortAt: string }> = [];

  let realizedPnl = 0;
  let freshOpenTrades = 0;
  let staleOpenTrades = 0;
  let missingMarkOpenTrades = 0;
  let freshUnrealizedPnl = 0;
  const seenRequestIds = new Set<string>();
  const seenPositionIds = new Set<string>();

  for (const aggregateInput of input.aggregates) {
    const revision = requireRevision(aggregateInput.revision);
    const state = validatePaperTradingState(
      aggregateInput.request,
      aggregateInput.position
    );
    const request = state.request;
    const position = state.position;

    if (seenRequestIds.has(request.id)) {
      throw new TypeError(
        `Duplicate paper aggregate supplied for requestId=${request.id}.`
      );
    }
    seenRequestIds.add(request.id);

    if (position !== null) {
      if (seenPositionIds.has(position.id)) {
        throw new TypeError(
          `Duplicate paper position supplied for positionId=${position.id}.`
        );
      }
      seenPositionIds.add(position.id);
    }

    if (request.userId !== userId) {
      throw new TypeError(
        "Paper portfolio aggregate userId must match the requested user."
      );
    }

    requireNotAfter(request.createdAt, asOfMs, "request.createdAt");

    if (
      request.status === "draft" ||
      request.status === "awaiting_market_data"
    ) {
      pendingRows.push({
        requestId: request.id,
        opportunityVersionId: request.opportunityVersionId,
        revision,
        symbol: request.orderDraft.instrument.symbol,
        market: request.orderDraft.instrument.market,
        quantity: request.orderDraft.quantity,
        status: request.status,
        createdAt: request.createdAt,
        expiresAt: request.expiresAt,
        sortAt: request.createdAt
      });
      continue;
    }

    if (
      request.status === "cancelled" ||
      request.status === "expired"
    ) {
      const terminalAt = terminalAtFor(
        request.status,
        request.cancelledAt,
        request.expiredAt
      );
      requireNotAfter(
        terminalAt,
        asOfMs,
        `request.${request.status === "cancelled" ? "cancelledAt" : "expiredAt"}`
      );
      terminalRows.push({
        requestId: request.id,
        opportunityVersionId: request.opportunityVersionId,
        revision,
        symbol: request.orderDraft.instrument.symbol,
        market: request.orderDraft.instrument.market,
        quantity: request.orderDraft.quantity,
        status: request.status,
        terminalAt,
        sortAt: terminalAt
      });
      continue;
    }

    if (position === null) {
      throw new TypeError(
        "Active/completed paper request requires a validated position."
      );
    }

    requireNotAfter(position.openedAt, asOfMs, "position.openedAt");

    if (request.status === "completed") {
      const closedAt = requireIso8601Timestamp(
        position.closedAt!,
        "position.closedAt"
      );
      requireNotAfter(closedAt, asOfMs, "position.closedAt");
      const rowRealizedPnl = numberOrThrow(
        position.realizedPnl,
        "position.realizedPnl"
      );
      const rowRealizedReturnPct = numberOrThrow(
        position.realizedReturnPct,
        "position.realizedReturnPct"
      );

      realizedPnl = addFinite(
        realizedPnl,
        rowRealizedPnl,
        "portfolio.realizedPnl"
      );
      closedRows.push({
        requestId: request.id,
        opportunityVersionId: request.opportunityVersionId,
        positionId: position.id,
        revision,
        symbol: position.instrument.symbol,
        market: position.instrument.market,
        direction: position.direction,
        quantity: position.quantity,
        entryPrice: position.entryPrice,
        openedAt: position.openedAt,
        stopLoss: position.stopLoss,
        target: position.target,
        exitPrice: numberOrThrow(
          position.exitPrice,
          "position.exitPrice"
        ),
        closedAt,
        exitReason: position.exitReason!,
        realizedPnl: rowRealizedPnl,
        realizedReturnPct: rowRealizedReturnPct,
        sortAt: closedAt
      });
      continue;
    }

    const suppliedMark = marksByPositionId.get(position.id);
    let markStatus: PaperPortfolioMarkStatus = "missing";
    let markPrice: number | null = null;
    let markedAt: string | null = null;
    let unrealizedPnl: number | null = null;
    let unrealizedReturnPct: number | null = null;
    let exitTrigger: PaperExitTrigger | null = null;

    if (suppliedMark === undefined) {
      missingMarkOpenTrades += 1;
    } else {
      usedMarkIds.add(position.id);
      const mark = markPaperPosition(
        position,
        suppliedMark
      );
      markPrice = mark.markPrice;
      markedAt = mark.markedAt;
      const markAgeMs =
        asOfMs -
        iso8601TimestampMs(
          mark.markedAt,
          "mark.markedAt"
        );

      if (markAgeMs > maxMarkAgeMs) {
        markStatus = "stale";
        staleOpenTrades += 1;
      } else {
        markStatus = "fresh";
        freshOpenTrades += 1;
        unrealizedPnl = mark.unrealizedPnl;
        unrealizedReturnPct = mark.unrealizedReturnPct;
        exitTrigger = mark.exitTrigger;
        freshUnrealizedPnl = addFinite(
          freshUnrealizedPnl,
          mark.unrealizedPnl,
          "portfolio.unrealizedPnl"
        );
      }
    }

    openRows.push({
      requestId: request.id,
      opportunityVersionId: request.opportunityVersionId,
      positionId: position.id,
      revision,
      symbol: position.instrument.symbol,
      market: position.instrument.market,
      direction: position.direction,
      quantity: position.quantity,
      entryPrice: position.entryPrice,
      openedAt: position.openedAt,
      stopLoss: position.stopLoss,
      target: position.target,
      markStatus,
      markPrice,
      markedAt,
      unrealizedPnl,
      unrealizedReturnPct,
      exitTrigger,
      sortAt: position.openedAt
    });
  }

  for (const positionId of marksByPositionId.keys()) {
    if (!usedMarkIds.has(positionId)) {
      throw new TypeError(
        `Paper mark positionId=${positionId} does not match an active paper position for this user.`
      );
    }
  }

  const openTrades = openRows
    .sort(newestFirst)
    .map(({ sortAt: _sortAt, ...row }) => row);
  const closedTrades = closedRows
    .sort(newestFirst)
    .map(({ sortAt: _sortAt, ...row }) => row);
  const pendingRequests = pendingRows
    .sort(newestFirst)
    .map(({ sortAt: _sortAt, ...row }) => row);
  const terminalRequests = terminalRows
    .sort(newestFirst)
    .map(({ sortAt: _sortAt, ...row }) => row);

  const allOpenTradesFresh =
    openTrades.length === freshOpenTrades;
  const unrealizedPnl =
    openTrades.length === 0
      ? 0
      : allOpenTradesFresh
        ? freshUnrealizedPnl
        : null;

  return {
    userId,
    asOf,
    maxMarkAgeSeconds,
    summary: {
      openTrades: openTrades.length,
      closedTrades: closedTrades.length,
      pendingRequests: pendingRequests.length,
      cancelledRequests: terminalRequests.filter(
        (request) => request.status === "cancelled"
      ).length,
      expiredRequests: terminalRequests.filter(
        (request) => request.status === "expired"
      ).length,
      freshOpenTrades,
      staleOpenTrades,
      missingMarkOpenTrades,
      realizedPnl,
      unrealizedPnl,
      totalPnl:
        unrealizedPnl === null
          ? null
          : addFinite(
              realizedPnl,
              unrealizedPnl,
              "portfolio.totalPnl"
            )
    },
    openTrades,
    closedTrades,
    pendingRequests,
    terminalRequests
  };
}
