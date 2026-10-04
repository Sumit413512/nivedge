import {
  createMarketDataFreshnessPolicy,
  type MarketDataFreshnessPolicy,
  type MarketQuoteObservation
} from "../../domain/market-data";
import {
  calculateClosedPaperPositionCostAdjustedPnl,
  paperFillSimulatedCharges,
  type PaperExitReason,
  type PaperExitTrigger,
  type PaperTradeDirection
} from "../../domain/paper-trading";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import { readFreshMarketQuote, type MarketQuoteProvider } from "../market-data/provider";
import { validatePaperTradingState } from "./aggregate";
import { markPaperTradingAggregate } from "./commands";
import type {
  PaperTradingAggregate,
  PaperTradingRepository
} from "./repository";

export interface PaperPortfolioMarkPolicy {
  readonly methodologyVersion: string;
  readonly freshnessPolicy: MarketDataFreshnessPolicy;
}

export interface PaperPortfolioPendingRequest {
  readonly kind: "pending";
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
  readonly kind: "terminal";
  readonly requestId: string;
  readonly opportunityVersionId: string;
  readonly revision: number;
  readonly symbol: string;
  readonly market: string;
  readonly quantity: number;
  readonly status: "cancelled" | "expired";
  readonly terminalAt: string;
}

export interface PaperPortfolioBasePosition {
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
  readonly entrySimulatedCharges: number;
}

export interface PaperPortfolioFreshMark {
  readonly status: "fresh";
  readonly quote: MarketQuoteObservation;
  readonly ageMs: number;
  readonly policyReference: string;
  readonly methodologyVersion: string;
  readonly markPrice: number;
  readonly markedAt: string;
  readonly unrealizedPnl: number;
  readonly unrealizedReturnPct: number;
  readonly entrySimulatedCharges: number;
  readonly unrealizedPnlAfterKnownCharges: number;
  readonly unrealizedReturnPctAfterKnownCharges: number;
  readonly exitTrigger: PaperExitTrigger;
}

export interface PaperPortfolioUnavailableMark {
  readonly status: "market_data_unavailable";
}

export interface PaperPortfolioBlockedMark {
  readonly status: "market_data_stale" | "market_data_future";
  readonly quote: MarketQuoteObservation;
  readonly ageMs: number;
  readonly policyReference: string;
}

export type PaperPortfolioOpenMark =
  | PaperPortfolioFreshMark
  | PaperPortfolioUnavailableMark
  | PaperPortfolioBlockedMark;

export interface PaperPortfolioOpenTrade
  extends PaperPortfolioBasePosition {
  readonly kind: "open";
  readonly mark: PaperPortfolioOpenMark;
}

export interface PaperPortfolioClosedTrade
  extends PaperPortfolioBasePosition {
  readonly kind: "closed";
  readonly closedAt: string;
  readonly exitPrice: number;
  readonly exitReason: PaperExitReason;
  readonly realizedPnl: number;
  readonly realizedReturnPct: number;
  readonly exitSimulatedCharges: number;
  readonly totalSimulatedCharges: number;
  readonly realizedPnlAfterSimulatedCharges: number;
  readonly realizedReturnPctAfterSimulatedCharges: number;
}

export interface PaperPortfolioSummary {
  readonly openTrades: number;
  readonly closedTrades: number;
  readonly pendingRequests: number;
  readonly cancelledRequests: number;
  readonly expiredRequests: number;
  readonly freshOpenTrades: number;
  readonly staleOpenTrades: number;
  readonly futureOpenTrades: number;
  readonly unavailableOpenTrades: number;
  /** Gross realized P&L from slippage-adjusted simulated fill prices. */
  readonly realizedPnl: number;
  readonly closedTradeSimulatedCharges: number;
  readonly realizedPnlAfterSimulatedCharges: number;
  readonly openEntrySimulatedCharges: number;
  /**
   * null means one or more open trades lack an approved fresh mark.
   * Zero means there are no open positions.
   */
  readonly unrealizedPnl: number | null;
  /**
   * Gross unrealized P&L less entry charges already incurred.
   * Future exit charges are intentionally not estimated.
   */
  readonly unrealizedPnlAfterKnownCharges: number | null;
  readonly totalPnl: number | null;
  /**
   * Closed P&L after entry+exit simulated charges plus open P&L after known
   * entry charges. null when current open P&L cannot be calculated safely.
   */
  readonly totalPnlAfterKnownCharges: number | null;
}

export interface PaperPortfolioReadModel {
  readonly userId: string;
  readonly evaluatedAt: string;
  readonly freshnessPolicy: MarketDataFreshnessPolicy;
  readonly markMethodologyVersion: string;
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

function finiteStoredNumber(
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

function requireNotAfter(
  timestamp: string,
  evaluatedAtMs: number,
  name: string
): void {
  if (
    iso8601TimestampMs(timestamp, name) >
    evaluatedAtMs
  ) {
    throw new TypeError(
      `${name} cannot be later than the portfolio evaluatedAt timestamp.`
    );
  }
}

function basePosition(
  aggregate: PaperTradingAggregate
): PaperPortfolioBasePosition {
  const position = aggregate.position;
  if (position === null) {
    throw new TypeError(
      "Paper portfolio position projection requires a position."
    );
  }

  return {
    requestId: aggregate.request.id,
    opportunityVersionId:
      aggregate.request.opportunityVersionId,
    positionId: position.id,
    revision: requireRevision(aggregate.revision),
    symbol: position.instrument.symbol,
    market: position.instrument.market,
    direction: position.direction,
    quantity: position.quantity,
    entryPrice: position.entryPrice,
    openedAt: position.openedAt,
    stopLoss: position.stopLoss,
    target: position.target,
    entrySimulatedCharges: paperFillSimulatedCharges(
      position.entryEvidence
    )
  };
}

function newestFirst(
  left: { readonly requestId: string; readonly sortAt: string },
  right: { readonly requestId: string; readonly sortAt: string }
): number {
  const timeDifference =
    iso8601TimestampMs(right.sortAt, "right.sortAt") -
    iso8601TimestampMs(left.sortAt, "left.sortAt");

  return timeDifference !== 0
    ? timeDifference
    : left.requestId.localeCompare(right.requestId);
}

function terminalTimestamp(
  aggregate: PaperTradingAggregate
): string {
  if (aggregate.request.status === "cancelled") {
    return requireIso8601Timestamp(
      aggregate.request.cancelledAt!,
      "request.cancelledAt"
    );
  }
  if (aggregate.request.status === "expired") {
    return requireIso8601Timestamp(
      aggregate.request.expiredAt!,
      "request.expiredAt"
    );
  }
  throw new TypeError(
    "terminalTimestamp requires a cancelled or expired request."
  );
}

function normalizeAggregate(
  aggregateInput: PaperTradingAggregate,
  userId: string
): PaperTradingAggregate {
  const revision = requireRevision(aggregateInput.revision);
  const state = validatePaperTradingState(
    aggregateInput.request,
    aggregateInput.position
  );

  if (state.request.userId !== userId) {
    throw new TypeError(
      "Paper portfolio aggregate userId must match the requested user."
    );
  }

  return {
    request: state.request,
    position: state.position,
    revision
  };
}

export async function readPaperPortfolioFromMarketProvider(
  repository: PaperTradingRepository,
  provider: MarketQuoteProvider,
  userIdInput: string,
  evaluatedAtInput: string,
  policyInput: PaperPortfolioMarkPolicy
): Promise<PaperPortfolioReadModel> {
  const userId = requireNonEmptyText(userIdInput, "userId");
  const evaluatedAt = requireIso8601Timestamp(
    evaluatedAtInput,
    "evaluatedAt"
  );
  const evaluatedAtMs = iso8601TimestampMs(
    evaluatedAt,
    "evaluatedAt"
  );
  const methodologyVersion = requireNonEmptyText(
    policyInput.methodologyVersion,
    "methodologyVersion"
  );
  const freshnessPolicy = createMarketDataFreshnessPolicy(
    policyInput.freshnessPolicy
  );

  const aggregateInputs = await repository.listForUser(userId);

  const openRows: Array<
    PaperPortfolioOpenTrade & { readonly sortAt: string }
  > = [];
  const closedRows: Array<
    PaperPortfolioClosedTrade & { readonly sortAt: string }
  > = [];
  const pendingRows: Array<
    PaperPortfolioPendingRequest & { readonly sortAt: string }
  > = [];
  const terminalRows: Array<
    PaperPortfolioTerminalRequest & { readonly sortAt: string }
  > = [];

  const seenRequests = new Set<string>();
  const seenPositions = new Set<string>();

  let realizedPnl = 0;
  let closedTradeSimulatedCharges = 0;
  let realizedPnlAfterSimulatedCharges = 0;
  let openEntrySimulatedCharges = 0;
  let freshUnrealizedPnl = 0;
  let freshUnrealizedPnlAfterKnownCharges = 0;
  let freshOpenTrades = 0;
  let staleOpenTrades = 0;
  let futureOpenTrades = 0;
  let unavailableOpenTrades = 0;

  for (const aggregateInput of aggregateInputs) {
    const aggregate = normalizeAggregate(
      aggregateInput,
      userId
    );
    const { request, position } = aggregate;

    if (seenRequests.has(request.id)) {
      throw new TypeError(
        `Duplicate paper aggregate supplied for requestId=${request.id}.`
      );
    }
    seenRequests.add(request.id);

    requireNotAfter(
      request.createdAt,
      evaluatedAtMs,
      "request.createdAt"
    );

    if (
      request.status === "draft" ||
      request.status === "awaiting_market_data"
    ) {
      pendingRows.push({
        kind: "pending",
        requestId: request.id,
        opportunityVersionId: request.opportunityVersionId,
        revision: aggregate.revision,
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
      const terminalAt = terminalTimestamp(aggregate);
      requireNotAfter(
        terminalAt,
        evaluatedAtMs,
        "request.terminalAt"
      );
      terminalRows.push({
        kind: "terminal",
        requestId: request.id,
        opportunityVersionId: request.opportunityVersionId,
        revision: aggregate.revision,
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
        "Active/completed paper request requires a position."
      );
    }
    if (seenPositions.has(position.id)) {
      throw new TypeError(
        `Duplicate paper position supplied for positionId=${position.id}.`
      );
    }
    seenPositions.add(position.id);

    requireNotAfter(
      position.openedAt,
      evaluatedAtMs,
      "position.openedAt"
    );

    if (request.status === "completed") {
      const closedAt = requireIso8601Timestamp(
        position.closedAt!,
        "position.closedAt"
      );
      requireNotAfter(
        closedAt,
        evaluatedAtMs,
        "position.closedAt"
      );

      const costAdjusted =
        calculateClosedPaperPositionCostAdjustedPnl(position);
      const rowRealizedPnl = finiteStoredNumber(
        costAdjusted.grossRealizedPnl,
        "position.realizedPnl"
      );
      const rowRealizedReturnPct = finiteStoredNumber(
        costAdjusted.grossRealizedReturnPct,
        "position.realizedReturnPct"
      );

      realizedPnl = addFinite(
        realizedPnl,
        rowRealizedPnl,
        "portfolio.realizedPnl"
      );
      closedTradeSimulatedCharges = addFinite(
        closedTradeSimulatedCharges,
        costAdjusted.totalSimulatedCharges,
        "portfolio.closedTradeSimulatedCharges"
      );
      realizedPnlAfterSimulatedCharges = addFinite(
        realizedPnlAfterSimulatedCharges,
        costAdjusted.realizedPnlAfterSimulatedCharges,
        "portfolio.realizedPnlAfterSimulatedCharges"
      );

      closedRows.push({
        kind: "closed",
        ...basePosition(aggregate),
        closedAt,
        exitPrice: finiteStoredNumber(
          position.exitPrice,
          "position.exitPrice"
        ),
        exitReason: position.exitReason!,
        realizedPnl: rowRealizedPnl,
        realizedReturnPct: rowRealizedReturnPct,
        exitSimulatedCharges:
          costAdjusted.exitSimulatedCharges,
        totalSimulatedCharges:
          costAdjusted.totalSimulatedCharges,
        realizedPnlAfterSimulatedCharges:
          costAdjusted.realizedPnlAfterSimulatedCharges,
        realizedReturnPctAfterSimulatedCharges:
          costAdjusted.realizedReturnPctAfterSimulatedCharges,
        sortAt: closedAt
      });
      continue;
    }

    openEntrySimulatedCharges = addFinite(
      openEntrySimulatedCharges,
      paperFillSimulatedCharges(position.entryEvidence),
      "portfolio.openEntrySimulatedCharges"
    );

    const quoteRead = await readFreshMarketQuote(
      provider,
      position.instrument,
      evaluatedAt,
      freshnessPolicy
    );

    let mark: PaperPortfolioOpenMark;

    if (quoteRead.status === "unavailable") {
      unavailableOpenTrades += 1;
      mark = {
        status: "market_data_unavailable"
      };
    } else if (quoteRead.status !== "fresh") {
      if (quoteRead.status === "stale") {
        staleOpenTrades += 1;
      } else {
        futureOpenTrades += 1;
      }

      mark = {
        status:
          quoteRead.status === "stale"
            ? "market_data_stale"
            : "market_data_future",
        quote: quoteRead.observation,
        ageMs: quoteRead.ageMs,
        policyReference: quoteRead.policyReference
      };
    } else {
      const marked = markPaperTradingAggregate(
        aggregate,
        {
          positionId: position.id,
          methodologyVersion,
          marketDataSourceReference:
            quoteRead.permit.quote.sourceReference,
          markedAt: evaluatedAt,
          markPrice: quoteRead.permit.quote.lastPrice
        }
      );

      freshOpenTrades += 1;
      freshUnrealizedPnl = addFinite(
        freshUnrealizedPnl,
        marked.mark.unrealizedPnl,
        "portfolio.unrealizedPnl"
      );
      freshUnrealizedPnlAfterKnownCharges = addFinite(
        freshUnrealizedPnlAfterKnownCharges,
        marked.mark.unrealizedPnlAfterKnownCharges,
        "portfolio.unrealizedPnlAfterKnownCharges"
      );

      mark = {
        status: "fresh",
        quote: quoteRead.permit.quote,
        ageMs: quoteRead.permit.ageMs,
        policyReference:
          quoteRead.permit.policyReference,
        methodologyVersion,
        markPrice: marked.mark.markPrice,
        markedAt: marked.mark.markedAt,
        unrealizedPnl: marked.mark.unrealizedPnl,
        unrealizedReturnPct:
          marked.mark.unrealizedReturnPct,
        entrySimulatedCharges:
          marked.mark.entrySimulatedCharges,
        unrealizedPnlAfterKnownCharges:
          marked.mark.unrealizedPnlAfterKnownCharges,
        unrealizedReturnPctAfterKnownCharges:
          marked.mark.unrealizedReturnPctAfterKnownCharges,
        exitTrigger: marked.mark.exitTrigger
      };
    }

    openRows.push({
      kind: "open",
      ...basePosition(aggregate),
      mark,
      sortAt: position.openedAt
    });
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
  const unrealizedPnlAfterKnownCharges =
    openTrades.length === 0
      ? 0
      : allOpenTradesFresh
        ? freshUnrealizedPnlAfterKnownCharges
        : null;

  return {
    userId,
    evaluatedAt,
    freshnessPolicy,
    markMethodologyVersion: methodologyVersion,
    summary: {
      openTrades: openTrades.length,
      closedTrades: closedTrades.length,
      pendingRequests: pendingRequests.length,
      cancelledRequests: terminalRequests.filter(
        (item) => item.status === "cancelled"
      ).length,
      expiredRequests: terminalRequests.filter(
        (item) => item.status === "expired"
      ).length,
      freshOpenTrades,
      staleOpenTrades,
      futureOpenTrades,
      unavailableOpenTrades,
      realizedPnl,
      closedTradeSimulatedCharges,
      realizedPnlAfterSimulatedCharges,
      openEntrySimulatedCharges,
      unrealizedPnl,
      unrealizedPnlAfterKnownCharges,
      totalPnl:
        unrealizedPnl === null
          ? null
          : addFinite(
              realizedPnl,
              unrealizedPnl,
              "portfolio.totalPnl"
            ),
      totalPnlAfterKnownCharges:
        unrealizedPnlAfterKnownCharges === null
          ? null
          : addFinite(
              realizedPnlAfterSimulatedCharges,
              unrealizedPnlAfterKnownCharges,
              "portfolio.totalPnlAfterKnownCharges"
            )
    },
    openTrades,
    closedTrades,
    pendingRequests,
    terminalRequests
  };
}
