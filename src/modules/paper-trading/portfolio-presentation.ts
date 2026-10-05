import type {
  PaperPortfolioClosedTrade,
  PaperPortfolioOpenTrade,
  PaperPortfolioPendingRequest,
  PaperPortfolioReadModel,
  PaperPortfolioTerminalRequest
} from "./portfolio-read-model";
import {
  formatPaperIst,
  formatPaperMoney,
  formatPaperNumber,
  formatPaperPercent,
  paperPnlTone,
  type PaperPresentationTone
} from "./presentation-formatters";

export interface PaperPortfolioSummaryItem {
  readonly label: string;
  readonly value: string;
  readonly tone: PaperPresentationTone;
  readonly note?: string;
}

export interface PaperPortfolioOpenTradePresentation {
  readonly requestId: string;
  readonly positionId: string;
  readonly symbol: string;
  readonly market: string;
  readonly side: "BUY" | "SELL";
  readonly quantity: string;
  readonly entry: string;
  readonly stopLoss: string;
  readonly target: string;
  readonly markLabel: string;
  readonly markPrice: string | null;
  readonly pnlLabel: string;
  readonly pnlValue: string | null;
  readonly pnlTone: PaperPresentationTone;
  readonly exitSignal: string;
  readonly updatedAt: string | null;
  readonly dataNote: string | null;
}

export interface PaperPortfolioClosedTradePresentation {
  readonly requestId: string;
  readonly positionId: string;
  readonly symbol: string;
  readonly market: string;
  readonly side: "BUY" | "SELL";
  readonly quantity: string;
  readonly entry: string;
  readonly exit: string;
  readonly netPnl: string;
  readonly netPnlTone: PaperPresentationTone;
  readonly netReturn: string;
  readonly charges: string;
  readonly exitReason: string;
  readonly closedAt: string;
}

export interface PaperPortfolioPendingPresentation {
  readonly requestId: string;
  readonly symbol: string;
  readonly market: string;
  readonly quantity: string;
  readonly statusLabel: string;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export interface PaperPortfolioTerminalPresentation {
  readonly requestId: string;
  readonly symbol: string;
  readonly market: string;
  readonly quantity: string;
  readonly statusLabel: "Cancelled" | "Expired";
  readonly terminalAt: string;
}

export interface PaperPortfolioPresentation {
  readonly evaluatedAt: string;
  readonly summary: readonly PaperPortfolioSummaryItem[];
  readonly openDataComplete: boolean;
  readonly openDataNote: string | null;
  readonly openTrades: readonly PaperPortfolioOpenTradePresentation[];
  readonly closedTrades: readonly PaperPortfolioClosedTradePresentation[];
  readonly pendingRequests: readonly PaperPortfolioPendingPresentation[];
  readonly terminalRequests: readonly PaperPortfolioTerminalPresentation[];
}

function directionSide(direction: "long" | "short"): "BUY" | "SELL" {
  return direction === "long" ? "BUY" : "SELL";
}

function humanize(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function exitSignalLabel(
  trigger: "none" | "stop_loss" | "target"
): string {
  switch (trigger) {
    case "stop_loss":
      return "Stop Loss reached";
    case "target":
      return "Target reached";
    case "none":
      return "No exit level reached";
  }
}

function openTradePresentation(
  trade: PaperPortfolioOpenTrade
): PaperPortfolioOpenTradePresentation {
  const base = {
    requestId: trade.requestId,
    positionId: trade.positionId,
    symbol: trade.symbol,
    market: trade.market,
    side: directionSide(trade.direction),
    quantity: formatPaperNumber(trade.quantity),
    entry: formatPaperMoney(trade.entryPrice),
    stopLoss: formatPaperMoney(trade.stopLoss),
    target:
      trade.target === null
        ? "Not set"
        : formatPaperMoney(trade.target)
  } as const;

  if (trade.mark.status === "fresh") {
    return Object.freeze({
      ...base,
      markLabel: "Fresh price",
      markPrice: formatPaperMoney(trade.mark.markPrice),
      pnlLabel: "P&L after entry charges",
      pnlValue: formatPaperMoney(trade.mark.netPnlToDate),
      pnlTone: paperPnlTone(trade.mark.netPnlToDate),
      exitSignal: exitSignalLabel(trade.mark.exitTrigger),
      updatedAt: formatPaperIst(trade.mark.markedAt),
      dataNote: null
    });
  }

  if (trade.mark.status === "market_data_stale") {
    return Object.freeze({
      ...base,
      markLabel: "Price stale",
      markPrice: null,
      pnlLabel: "Current P&L",
      pnlValue: null,
      pnlTone: "neutral" as const,
      exitSignal: "Waiting for fresh price",
      updatedAt: formatPaperIst(trade.mark.quote.observedAt),
      dataNote:
        "Current P&L is hidden because the latest market price is stale."
    });
  }

  if (trade.mark.status === "market_data_future") {
    return Object.freeze({
      ...base,
      markLabel: "Price time invalid",
      markPrice: null,
      pnlLabel: "Current P&L",
      pnlValue: null,
      pnlTone: "neutral" as const,
      exitSignal: "Waiting for valid price time",
      updatedAt: formatPaperIst(trade.mark.quote.observedAt),
      dataNote:
        "Current P&L is hidden because the market price timestamp is later than the portfolio check time."
    });
  }

  return Object.freeze({
    ...base,
    markLabel: "Price unavailable",
    markPrice: null,
    pnlLabel: "Current P&L",
    pnlValue: null,
    pnlTone: "neutral" as const,
    exitSignal: "Waiting for market data",
    updatedAt: null,
    dataNote:
      "Current P&L is hidden until a fresh market price is available."
  });
}

function closedTradePresentation(
  trade: PaperPortfolioClosedTrade
): PaperPortfolioClosedTradePresentation {
  return Object.freeze({
    requestId: trade.requestId,
    positionId: trade.positionId,
    symbol: trade.symbol,
    market: trade.market,
    side: directionSide(trade.direction),
    quantity: formatPaperNumber(trade.quantity),
    entry: formatPaperMoney(trade.entryPrice),
    exit: formatPaperMoney(trade.exitPrice),
    netPnl: formatPaperMoney(trade.netRealizedPnl),
    netPnlTone: paperPnlTone(trade.netRealizedPnl),
    netReturn: formatPaperPercent(trade.netRealizedReturnPct),
    charges: formatPaperMoney(trade.totalSimulatedCharges),
    exitReason: humanize(trade.exitReason),
    closedAt: formatPaperIst(trade.closedAt)
  });
}

function pendingPresentation(
  request: PaperPortfolioPendingRequest
): PaperPortfolioPendingPresentation {
  return Object.freeze({
    requestId: request.requestId,
    symbol: request.symbol,
    market: request.market,
    quantity: formatPaperNumber(request.quantity),
    statusLabel:
      request.status === "draft"
        ? "Draft"
        : "Waiting for market data",
    createdAt: formatPaperIst(request.createdAt),
    expiresAt: formatPaperIst(request.expiresAt)
  });
}

function terminalPresentation(
  request: PaperPortfolioTerminalRequest
): PaperPortfolioTerminalPresentation {
  return Object.freeze({
    requestId: request.requestId,
    symbol: request.symbol,
    market: request.market,
    quantity: formatPaperNumber(request.quantity),
    statusLabel:
      request.status === "cancelled" ? "Cancelled" : "Expired",
    terminalAt: formatPaperIst(request.terminalAt)
  });
}

export function createPaperPortfolioPresentation(
  portfolio: PaperPortfolioReadModel
): PaperPortfolioPresentation {
  const openDataComplete =
    portfolio.summary.staleOpenTrades === 0 &&
    portfolio.summary.futureOpenTrades === 0 &&
    portfolio.summary.unavailableOpenTrades === 0;

  const summary: PaperPortfolioSummaryItem[] = [
    {
      label: "Open Trades",
      value: formatPaperNumber(portfolio.summary.openTrades),
      tone: portfolio.summary.openTrades > 0 ? "active" : "neutral"
    },
    {
      label: "Closed Trades",
      value: formatPaperNumber(portfolio.summary.closedTrades),
      tone: "neutral"
    },
    {
      label: "Waiting",
      value: formatPaperNumber(portfolio.summary.pendingRequests),
      tone: portfolio.summary.pendingRequests > 0 ? "pending" : "neutral"
    },
    {
      label: "Net Realized P&L",
      value: formatPaperMoney(portfolio.summary.netRealizedPnl),
      tone: paperPnlTone(portfolio.summary.netRealizedPnl)
    },
    {
      label: "Open P&L",
      value:
        portfolio.summary.netUnrealizedPnlToDate === null
          ? "Unavailable"
          : formatPaperMoney(portfolio.summary.netUnrealizedPnlToDate),
      tone:
        portfolio.summary.netUnrealizedPnlToDate === null
          ? "neutral"
          : paperPnlTone(portfolio.summary.netUnrealizedPnlToDate),
      ...(portfolio.summary.netUnrealizedPnlToDate === null
        ? { note: "Needs fresh prices for every open trade." }
        : {})
    },
    {
      label: "Total P&L",
      value:
        portfolio.summary.netTotalPnlToDate === null
          ? "Unavailable"
          : formatPaperMoney(portfolio.summary.netTotalPnlToDate),
      tone:
        portfolio.summary.netTotalPnlToDate === null
          ? "neutral"
          : paperPnlTone(portfolio.summary.netTotalPnlToDate),
      ...(portfolio.summary.netTotalPnlToDate === null
        ? { note: "Hidden until all open trades have fresh prices." }
        : {})
    },
    {
      label: "Charges to date",
      value: formatPaperMoney(portfolio.summary.simulatedChargesToDate),
      tone: "neutral"
    }
  ];

  return Object.freeze({
    evaluatedAt: formatPaperIst(portfolio.evaluatedAt),
    summary: Object.freeze(summary),
    openDataComplete,
    openDataNote: openDataComplete
      ? null
      : "Some open trades do not have a fresh market price, so open and total P&L stay unavailable.",
    openTrades: Object.freeze(
      portfolio.openTrades.map(openTradePresentation)
    ),
    closedTrades: Object.freeze(
      portfolio.closedTrades.map(closedTradePresentation)
    ),
    pendingRequests: Object.freeze(
      portfolio.pendingRequests.map(pendingPresentation)
    ),
    terminalRequests: Object.freeze(
      portfolio.terminalRequests.map(terminalPresentation)
    )
  });
}
