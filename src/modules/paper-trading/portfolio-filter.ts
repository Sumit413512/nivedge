import {
  canonicalOptionSides,
  type CanonicalOptionSide,
  type CanonicalOptionContractRef
} from "../../domain/broker";
import {
  requireIsoDate,
  requireNonEmptyText
} from "../../domain/validation";
import type {
  PaperPortfolioClosedTrade,
  PaperPortfolioOpenTrade,
  PaperPortfolioPendingRequest,
  PaperPortfolioReadModel,
  PaperPortfolioSummary,
  PaperPortfolioTerminalRequest
} from "./portfolio-read-model";

export interface PaperPortfolioOptionSelection {
  readonly underlying: string;
  readonly expiry?: string;
  readonly strike?: number;
  readonly optionSide?: CanonicalOptionSide;
}

export interface PaperPortfolioOptionFilterCounts {
  readonly totalRows: number;
  readonly matchedRows: number;
  readonly excludedUnclassifiedRows: number;
  readonly excludedOtherRows: number;
}

export interface PaperPortfolioOptionFilterResult {
  readonly selection: PaperPortfolioOptionSelection;
  readonly portfolio: PaperPortfolioReadModel;
  readonly counts: PaperPortfolioOptionFilterCounts;
}

type PortfolioRow =
  | PaperPortfolioOpenTrade
  | PaperPortfolioClosedTrade
  | PaperPortfolioPendingRequest
  | PaperPortfolioTerminalRequest;

function addFinite(total: number, value: number, name: string): number {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${name} must be finite.`);
  }
  const next = total + value;
  if (!Number.isFinite(next)) {
    throw new TypeError(`${name} must remain finite.`);
  }
  return next;
}

function normalizeSelection(
  input: PaperPortfolioOptionSelection
): PaperPortfolioOptionSelection {
  const underlying = requireNonEmptyText(
    input.underlying,
    "selection.underlying"
  );
  const expiry =
    input.expiry === undefined
      ? undefined
      : requireIsoDate(input.expiry, "selection.expiry");

  let strike: number | undefined;
  if (input.strike !== undefined) {
    if (!Number.isFinite(input.strike) || input.strike <= 0) {
      throw new TypeError(
        "selection.strike must be a positive finite number."
      );
    }
    if (expiry === undefined) {
      throw new TypeError(
        "selection.strike requires selection.expiry."
      );
    }
    strike = input.strike;
  }

  let optionSide: CanonicalOptionSide | undefined;
  if (input.optionSide !== undefined) {
    if (
      !(canonicalOptionSides as readonly string[]).includes(
        input.optionSide
      )
    ) {
      throw new TypeError(
        "selection.optionSide must be call or put."
      );
    }
    if (strike === undefined) {
      throw new TypeError(
        "selection.optionSide requires selection.strike."
      );
    }
    optionSide = input.optionSide;
  }

  return {
    underlying,
    ...(expiry === undefined ? {} : { expiry }),
    ...(strike === undefined ? {} : { strike }),
    ...(optionSide === undefined ? {} : { optionSide })
  };
}

function contractMatchesSelection(
  contract: CanonicalOptionContractRef,
  selection: PaperPortfolioOptionSelection
): boolean {
  return (
    contract.underlying === selection.underlying &&
    (selection.expiry === undefined ||
      contract.expiry === selection.expiry) &&
    (selection.strike === undefined ||
      contract.strike === selection.strike) &&
    (selection.optionSide === undefined ||
      contract.optionSide === selection.optionSide)
  );
}

function filterRows<T extends PortfolioRow>(
  rows: readonly T[],
  selection: PaperPortfolioOptionSelection
): readonly T[] {
  return rows.filter(
    (row) =>
      row.optionContract !== null &&
      contractMatchesSelection(row.optionContract, selection)
  );
}

function summarizeRows(
  openTrades: readonly PaperPortfolioOpenTrade[],
  closedTrades: readonly PaperPortfolioClosedTrade[],
  pendingRequests: readonly PaperPortfolioPendingRequest[],
  terminalRequests: readonly PaperPortfolioTerminalRequest[]
): PaperPortfolioSummary {
  let grossRealizedPnl = 0;
  let realizedSimulatedCharges = 0;
  let netRealizedPnl = 0;

  for (const trade of closedTrades) {
    grossRealizedPnl = addFinite(
      grossRealizedPnl,
      trade.grossRealizedPnl,
      "portfolio.grossRealizedPnl"
    );
    realizedSimulatedCharges = addFinite(
      realizedSimulatedCharges,
      trade.totalSimulatedCharges,
      "portfolio.realizedSimulatedCharges"
    );
    netRealizedPnl = addFinite(
      netRealizedPnl,
      trade.netRealizedPnl,
      "portfolio.netRealizedPnl"
    );
  }

  let freshOpenTrades = 0;
  let staleOpenTrades = 0;
  let futureOpenTrades = 0;
  let unavailableOpenTrades = 0;
  let freshGrossUnrealizedPnl = 0;
  let freshNetPnlToDate = 0;
  let openEntrySimulatedCharges = 0;

  for (const trade of openTrades) {
    openEntrySimulatedCharges = addFinite(
      openEntrySimulatedCharges,
      trade.entrySimulatedCharges,
      "portfolio.openEntrySimulatedCharges"
    );

    if (trade.mark.status === "fresh") {
      freshOpenTrades += 1;
      freshGrossUnrealizedPnl = addFinite(
        freshGrossUnrealizedPnl,
        trade.mark.grossUnrealizedPnl,
        "portfolio.grossUnrealizedPnl"
      );
      freshNetPnlToDate = addFinite(
        freshNetPnlToDate,
        trade.mark.netPnlToDate,
        "portfolio.netUnrealizedPnlToDate"
      );
    } else if (trade.mark.status === "market_data_stale") {
      staleOpenTrades += 1;
    } else if (trade.mark.status === "market_data_future") {
      futureOpenTrades += 1;
    } else {
      unavailableOpenTrades += 1;
    }
  }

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
    netUnrealizedPnlToDate === null
      ? null
      : addFinite(
          netRealizedPnl,
          netUnrealizedPnlToDate,
          "portfolio.netTotalPnlToDate"
        );

  return {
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
  };
}

function rowCount(portfolio: PaperPortfolioReadModel): number {
  return (
    portfolio.openTrades.length +
    portfolio.closedTrades.length +
    portfolio.pendingRequests.length +
    portfolio.terminalRequests.length
  );
}

function countUnclassified(rows: readonly PortfolioRow[]): number {
  return rows.filter((row) => row.optionContract === null).length;
}

/**
 * Narrows an already owner-scoped portfolio only by durable stored option
 * identity. URL/search context is never used to infer identity from symbols,
 * so legacy rows without optionContract remain outside a filtered view.
 */
export function filterPaperPortfolioByOptionSelection(
  portfolio: PaperPortfolioReadModel,
  selectionInput: PaperPortfolioOptionSelection
): PaperPortfolioOptionFilterResult {
  const selection = normalizeSelection(selectionInput);
  const openTrades = filterRows(portfolio.openTrades, selection);
  const closedTrades = filterRows(portfolio.closedTrades, selection);
  const pendingRequests = filterRows(
    portfolio.pendingRequests,
    selection
  );
  const terminalRequests = filterRows(
    portfolio.terminalRequests,
    selection
  );

  const totalRows = rowCount(portfolio);
  const matchedRows =
    openTrades.length +
    closedTrades.length +
    pendingRequests.length +
    terminalRequests.length;
  const allRows: readonly PortfolioRow[] = [
    ...portfolio.openTrades,
    ...portfolio.closedTrades,
    ...portfolio.pendingRequests,
    ...portfolio.terminalRequests
  ];
  const excludedUnclassifiedRows = countUnclassified(allRows);

  return {
    selection,
    counts: {
      totalRows,
      matchedRows,
      excludedUnclassifiedRows,
      excludedOtherRows:
        totalRows - matchedRows - excludedUnclassifiedRows
    },
    portfolio: {
      ...portfolio,
      summary: summarizeRows(
        openTrades,
        closedTrades,
        pendingRequests,
        terminalRequests
      ),
      openTrades,
      closedTrades,
      pendingRequests,
      terminalRequests
    }
  };
}
