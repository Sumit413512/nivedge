import type { CanonicalOptionContractRef } from "../../domain/broker";
import {
  createMarketDataFreshnessPolicy,
  type MarketDataFreshnessPolicy,
  type MarketQuoteObservation
} from "../../domain/market-data";
import type {
  PaperExitReason,
  PaperExitTrigger,
  PaperTradeDirection
} from "../../domain/paper-trading";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import { readFreshMarketQuote, type MarketQuoteProvider } from "../market-data/provider";
import { validatePaperTradingState } from "./aggregate";
import { markPaperTradingAggregate } from "./commands";
import {
  calculateClosedPaperPositionAccounting,
  calculateOpenPaperPositionAccounting,
  paperFillSimulatedCharges
} from "./accounting";
import type {
  PaperTradingAggregate,
  PaperTradingRepository
} from "./repository";

export interface PaperPortfolioMarkPolicy {
  readonly methodologyVersion: string;
  readonly freshnessPolicy: MarketDataFreshnessPolicy;
}

export const maxConcurrentPaperPortfolioQuoteReads = 4;

export interface PaperPortfolioPendingRequest {
  readonly kind: "pending";
  readonly requestId: string;
  readonly opportunityVersionId: string;
  readonly revision: number;
  readonly symbol: string;
  readonly market: string;
  readonly optionContract: CanonicalOptionContractRef | null;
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
  readonly optionContract: CanonicalOptionContractRef | null;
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
  readonly optionContract: CanonicalOptionContractRef | null;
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
  /** Backward-compatible gross unrealized P&L alias. */
  readonly unrealizedPnl: number;
  /** Backward-compatible gross unrealized return alias. */
  readonly unrealizedReturnPct: number;
  readonly grossUnrealizedPnl: number;
  readonly grossUnrealizedReturnPct: number;
  readonly entrySimulatedCharges: number;
  /**
   * Gross mark-to-market P&L less entry charges already incurred.
   * Future exit charges are not estimated here.
   */
  readonly netPnlToDate: number;
  readonly netReturnPctToDate: number;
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
  /** Backward-compatible gross realized P&L alias. */
  readonly realizedPnl: number;
  /** Backward-compatible gross realized return alias. */
  readonly realizedReturnPct: number;
  readonly grossRealizedPnl: number;
  readonly grossRealizedReturnPct: number;
  readonly exitSimulatedCharges: number;
  readonly totalSimulatedCharges: number;
  readonly netRealizedPnl: number;
  readonly netRealizedReturnPct: number;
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
  /** Backward-compatible gross realized P&L alias. */
  readonly realizedPnl: number;
  /** Backward-compatible gross unrealized P&L alias. */
  readonly unrealizedPnl: number | null;
  /** Backward-compatible gross total P&L alias. */
  readonly totalPnl: number | null;
  readonly grossRealizedPnl: number;
  readonly realizedSimulatedCharges: number;
  readonly netRealizedPnl: number;
  /**
   * null means one or more open trades lack an approved fresh mark.
   * Zero means there are no open positions.
   */
  readonly grossUnrealizedPnl: number | null;
  readonly openEntrySimulatedCharges: number;
  readonly netUnrealizedPnlToDate: number | null;
  readonly grossTotalPnl: number | null;
  readonly simulatedChargesToDate: number;
  readonly netTotalPnlToDate: number | null;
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
    optionContract: position.instrument.optionContract ?? null,
    direction: position.direction,
    quantity: position.quantity,
    entryPrice: position.entryPrice,
    openedAt: position.openedAt,
    stopLoss: position.stopLoss,
    target: position.target,
    entrySimulatedCharges: paperFillSimulatedCharges(position.entryEvidence)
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

async function mapWithBoundedConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  project: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (
    !Number.isSafeInteger(concurrency) ||
    concurrency <= 0
  ) {
    throw new TypeError(
      "Paper portfolio quote concurrency must be a positive safe integer."
    );
  }

  const results = new Array<R>(items.length);
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await project(items[index], index);
    }
  }

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, () => worker())
  );
  return results;
}

export async function readPaperPortfolioFromMarketProvider(
  repository: PaperTradingRepository,
  provider: MarketQuoteProvider,
  userIdInput: string,
  evaluatedAtInput: string,
  policyInput: PaperPortfolioMarkPolicy
): Promise<PaperPortfolioReadModel> {
  return projectPaperPortfolioFromMarketProvider(
    await repository.listForUser(userIdInput), provider, userIdInput, evaluatedAtInput, policyInput
  );
}

/** Projects one consistent storage snapshot without inventing repository write methods. */
export async function projectPaperPortfolioFromMarketProvider(
  aggregateInputs: readonly PaperTradingAggregate[],
  provider: MarketQuoteProvider | ((aggregate: PaperTradingAggregate) => MarketQuoteProvider),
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
  const openCandidates: PaperTradingAggregate[] = [];

  const seenRequests = new Set<string>();
  const seenPositions = new Set<string>();

  let grossRealizedPnl = 0;
  let realizedSimulatedCharges = 0;
  let netRealizedPnl = 0;
  let freshGrossUnrealizedPnl = 0;
  let freshNetPnlToDate = 0;
  let openEntrySimulatedCharges = 0;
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
        optionContract: request.orderDraft.instrument.optionContract ?? null,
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
        optionContract: request.orderDraft.instrument.optionContract ?? null,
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

      const accounting =
        calculateClosedPaperPositionAccounting(position);

      grossRealizedPnl = addFinite(
        grossRealizedPnl,
        accounting.grossRealizedPnl,
        "portfolio.grossRealizedPnl"
      );
      realizedSimulatedCharges = addFinite(
        realizedSimulatedCharges,
        accounting.totalSimulatedCharges,
        "portfolio.realizedSimulatedCharges"
      );
      netRealizedPnl = addFinite(
        netRealizedPnl,
        accounting.netRealizedPnl,
        "portfolio.netRealizedPnl"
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
        realizedPnl: accounting.grossRealizedPnl,
        realizedReturnPct:
          accounting.grossRealizedReturnPct,
        grossRealizedPnl:
          accounting.grossRealizedPnl,
        grossRealizedReturnPct:
          accounting.grossRealizedReturnPct,
        entrySimulatedCharges:
          accounting.entrySimulatedCharges,
        exitSimulatedCharges:
          accounting.exitSimulatedCharges,
        totalSimulatedCharges:
          accounting.totalSimulatedCharges,
        netRealizedPnl:
          accounting.netRealizedPnl,
        netRealizedReturnPct:
          accounting.netRealizedReturnPct,
        sortAt: closedAt
      });
      continue;
    }

    openCandidates.push(aggregate);
  }

  const openProjections = await mapWithBoundedConcurrency(
    openCandidates,
    maxConcurrentPaperPortfolioQuoteReads,
    async (aggregate) => {
      const position = aggregate.position;
      if (position === null) {
        throw new TypeError(
          "Open paper portfolio candidate requires a position."
        );
      }

      const quoteRead = await readFreshMarketQuote(
        typeof provider === "function" ? provider(aggregate) : provider,
        position.instrument,
        evaluatedAt,
        freshnessPolicy
      );

      let mark: PaperPortfolioOpenMark;
      let freshGrossContribution = 0;
      let freshNetContribution = 0;
      let freshCount = 0;
      let staleCount = 0;
      let futureCount = 0;
      let unavailableCount = 0;

      if (quoteRead.status === "unavailable") {
        unavailableCount = 1;
        mark = {
          status: "market_data_unavailable"
        };
      } else if (quoteRead.status !== "fresh") {
        if (quoteRead.status === "stale") {
          staleCount = 1;
        } else {
          futureCount = 1;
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

        const accounting =
          calculateOpenPaperPositionAccounting(
            position,
            marked.mark.markPrice
          );

        freshCount = 1;
        freshGrossContribution =
          accounting.grossUnrealizedPnl;
        freshNetContribution =
          accounting.netPnlToDate;

        mark = {
          status: "fresh",
          quote: quoteRead.permit.quote,
          ageMs: quoteRead.permit.ageMs,
          policyReference:
            quoteRead.permit.policyReference,
          methodologyVersion,
          markPrice: marked.mark.markPrice,
          markedAt: marked.mark.markedAt,
          unrealizedPnl:
            accounting.grossUnrealizedPnl,
          unrealizedReturnPct:
            accounting.grossUnrealizedReturnPct,
          grossUnrealizedPnl:
            accounting.grossUnrealizedPnl,
          grossUnrealizedReturnPct:
            accounting.grossUnrealizedReturnPct,
          entrySimulatedCharges:
            accounting.entrySimulatedCharges,
          netPnlToDate:
            accounting.netPnlToDate,
          netReturnPctToDate:
            accounting.netReturnPctToDate,
          exitTrigger: marked.mark.exitTrigger
        };
      }

      return {
        row: {
          kind: "open" as const,
          ...basePosition(aggregate),
          mark,
          sortAt: position.openedAt
        },
        freshGrossContribution,
        freshNetContribution,
        entrySimulatedCharges:
          paperFillSimulatedCharges(
            position.entryEvidence
          ),
        freshCount,
        staleCount,
        futureCount,
        unavailableCount
      };
    }
  );

  for (const projection of openProjections) {
    freshOpenTrades += projection.freshCount;
    staleOpenTrades += projection.staleCount;
    futureOpenTrades += projection.futureCount;
    unavailableOpenTrades += projection.unavailableCount;
    freshGrossUnrealizedPnl = addFinite(
      freshGrossUnrealizedPnl,
      projection.freshGrossContribution,
      "portfolio.grossUnrealizedPnl"
    );
    freshNetPnlToDate = addFinite(
      freshNetPnlToDate,
      projection.freshNetContribution,
      "portfolio.netUnrealizedPnlToDate"
    );
    openEntrySimulatedCharges = addFinite(
      openEntrySimulatedCharges,
      projection.entrySimulatedCharges,
      "portfolio.openEntrySimulatedCharges"
    );
    openRows.push(projection.row);
  }

  const openTrades = openRows  const openTrades = openRows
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
  const grossUnrealizedPnl =
    openTrades.length === 0
      ? 0
      : allOpenTradesFresh
        ? freshGrossUnrealizedPnl
        : null;
  const netUnrealizedPnlToDate =
    openTrades.length === 0
      ? 0
      : allOpenTradesFresh
        ? freshNetPnlToDate
        : null;
  const grossTotalPnl =
    grossUnrealizedPnl === null
      ? null
      : addFinite(
          grossRealizedPnl,
          grossUnrealizedPnl,
          "portfolio.grossTotalPnl"
        );
  const simulatedChargesToDate = addFinite(
    realizedSimulatedCharges,
    openEntrySimulatedCharges,
    "portfolio.simulatedChargesToDate"
  );
  const netTotalPnlToDate =
    grossTotalPnl === null ||
    netUnrealizedPnlToDate === null
      ? null
      : addFinite(
          netRealizedPnl,
          netUnrealizedPnlToDate,
          "portfolio.netTotalPnlToDate"
        );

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
      realizedPnl: grossRealizedPnl,
      unrealizedPnl: grossUnrealizedPnl,
      totalPnl: grossTotalPnl,
      grossRealizedPnl,
      realizedSimulatedCharges,
      netRealizedPnl,
      grossUnrealizedPnl,
      openEntrySimulatedCharges,
      netUnrealizedPnlToDate,
      grossTotalPnl,
      simulatedChargesToDate,
      netTotalPnlToDate
    },
    openTrades,
    closedTrades,
    pendingRequests,
    terminalRequests
  };
}
