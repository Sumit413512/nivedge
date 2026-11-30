import type { CanonicalOptionContractRef } from "../../domain/broker";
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
  paperPnlTone,
  type PaperTradePresentationTone
} from "./presentation-format";

export interface PaperTradeListMetric {
  readonly label: string;
  readonly value: string;
}

export interface PaperTradeListItemPresentation {
  readonly requestId: string;
  readonly symbol: string;
  readonly market: string;
  readonly contractLabel: string | null;
  readonly side: "BUY" | "SELL" | null;
  readonly statusLabel: string;
  readonly statusTone: PaperTradePresentationTone;
  readonly quantity: string;
  readonly pnlLabel: string | null;
  readonly pnlValue: string | null;
  readonly pnlTone: PaperTradePresentationTone;
  readonly timeLabel: string;
  readonly timeValue: string;
  readonly metrics: readonly PaperTradeListMetric[];
  readonly note: string | null;
}

export interface PaperTradePortfolioSummaryPresentation {
  readonly openTrades: string;
  readonly closedTrades: string;
  readonly waitingTrades: string;
  readonly closedNetPnl: string;
  readonly currentNetPnl: string | null;
  readonly chargesToDate: string;
  readonly currentPnlNote: string | null;
}

export interface PaperTradePortfolioPresentation {
  readonly evaluatedAt: string;
  readonly summary: PaperTradePortfolioSummaryPresentation;
  readonly openTrades: readonly PaperTradeListItemPresentation[];
  readonly waitingTrades: readonly PaperTradeListItemPresentation[];
  readonly closedTrades: readonly PaperTradeListItemPresentation[];
  readonly otherHistory: readonly PaperTradeListItemPresentation[];
  readonly totalRows: number;
}

function sideForDirection(
  direction: "long" | "short"
): "BUY" | "SELL" {
  return direction === "long" ? "BUY" : "SELL";
}

function optionContractLabel(
  contract: CanonicalOptionContractRef | null | undefined
): string | null {
  if (contract === null || contract === undefined) return null;
  return `${contract.underlying} · ${contract.expiry} · ${formatPaperNumber(contract.strike)} ${contract.optionSide.toUpperCase()}`;
}

function targetValue(target: number | null): string {
  return target === null ? "Not set" : formatPaperMoney(target);
}

function openMarkPresentation(
  trade: PaperPortfolioOpenTrade
): Pick<
  PaperTradeListItemPresentation,
  "pnlLabel" | "pnlValue" | "pnlTone" | "note" | "metrics" | "timeLabel" | "timeValue"
> {
  const base: PaperTradeListMetric[] = [
    { label: "Entry", value: formatPaperMoney(trade.entryPrice) },
    { label: "Stop Loss", value: formatPaperMoney(trade.stopLoss) },
    { label: "Target", value: targetValue(trade.target) }
  ];

  if (trade.mark.status === "fresh") {
    return {
      pnlLabel: "Net P&L to date",
      pnlValue: formatPaperMoney(trade.mark.netPnlToDate),
      pnlTone: paperPnlTone(trade.mark.netPnlToDate),
      note:
        trade.mark.exitTrigger === "none"
          ? null
          : trade.mark.exitTrigger === "stop_loss"
            ? "Stop Loss level has been reached. A completed paper exit requires approved executable quote evidence."
            : "Target level has been reached. A completed paper exit requires approved executable quote evidence.",
      metrics: Object.freeze([
        ...base,
        { label: "Last price", value: formatPaperMoney(trade.mark.markPrice) },
        {
          label: "Entry charges",
          value: formatPaperMoney(trade.mark.entrySimulatedCharges)
        }
      ]),
      timeLabel: "Updated",
      timeValue: formatPaperIst(trade.mark.markedAt)
    };
  }

  const note =
    trade.mark.status === "market_data_stale"
      ? "Current P&L is unavailable because the latest market price is stale."
      : trade.mark.status === "market_data_future"
        ? "Current P&L is unavailable because the market timestamp is ahead of the allowed clock window."
        : "Current P&L is unavailable because a fresh market price is not available.";

  return {
    pnlLabel: "Current P&L",
    pnlValue: null,
    pnlTone: "neutral",
    note,
    metrics: Object.freeze(base),
    timeLabel: "Opened",
    timeValue: formatPaperIst(trade.openedAt)
  };
}

function openTradePresentation(
  trade: PaperPortfolioOpenTrade
): PaperTradeListItemPresentation {
  return Object.freeze({
    requestId: trade.requestId,
    symbol: trade.symbol,
    market: trade.market,
    contractLabel: optionContractLabel(trade.optionContract),
    side: sideForDirection(trade.direction),
    statusLabel: "Open",
    statusTone: "active",
    quantity: formatPaperNumber(trade.quantity),
    ...openMarkPresentation(trade)
  });
}

function closedTradePresentation(
  trade: PaperPortfolioClosedTrade
): PaperTradeListItemPresentation {
  return Object.freeze({
    requestId: trade.requestId,
    symbol: trade.symbol,
    market: trade.market,
    contractLabel: optionContractLabel(trade.optionContract),
    side: sideForDirection(trade.direction),
    statusLabel: "Closed",
    statusTone: "neutral",
    quantity: formatPaperNumber(trade.quantity),
    pnlLabel: "Net P&L",
    pnlValue: formatPaperMoney(trade.netRealizedPnl),
    pnlTone: paperPnlTone(trade.netRealizedPnl),
    timeLabel: "Closed",
    timeValue: formatPaperIst(trade.closedAt),
    metrics: Object.freeze([
      { label: "Entry", value: formatPaperMoney(trade.entryPrice) },
      { label: "Exit", value: formatPaperMoney(trade.exitPrice) },
      {
        label: "Charges",
        value: formatPaperMoney(trade.totalSimulatedCharges)
      },
      {
        label: "Gross P&L",
        value: formatPaperMoney(trade.grossRealizedPnl)
      }
    ]),
    note: `Exit: ${trade.exitReason.replaceAll("_", " ")}`
  });
}

function pendingTradePresentation(
  trade: PaperPortfolioPendingRequest
): PaperTradeListItemPresentation {
  const waiting = trade.status === "awaiting_market_data";
  return Object.freeze({
    requestId: trade.requestId,
    symbol: trade.symbol,
    market: trade.market,
    contractLabel: optionContractLabel(trade.optionContract),
    side: null,
    statusLabel: waiting ? "Waiting for market data" : "Draft",
    statusTone: waiting ? "pending" : "neutral",
    quantity: formatPaperNumber(trade.quantity),
    pnlLabel: null,
    pnlValue: null,
    pnlTone: "neutral",
    timeLabel: "Created",
    timeValue: formatPaperIst(trade.createdAt),
    metrics: Object.freeze([
      { label: "Expires", value: formatPaperIst(trade.expiresAt) }
    ]),
    note: waiting
      ? "No simulated position exists until approved market data produces a paper fill."
      : "Complete the paper plan before waiting for market data."
  });
}

function terminalTradePresentation(
  trade: PaperPortfolioTerminalRequest
): PaperTradeListItemPresentation {
  return Object.freeze({
    requestId: trade.requestId,
    symbol: trade.symbol,
    market: trade.market,
    contractLabel: optionContractLabel(trade.optionContract),
    side: null,
    statusLabel: trade.status === "cancelled" ? "Cancelled" : "Expired",
    statusTone: "neutral",
    quantity: formatPaperNumber(trade.quantity),
    pnlLabel: null,
    pnlValue: null,
    pnlTone: "neutral",
    timeLabel: trade.status === "cancelled" ? "Cancelled" : "Expired",
    timeValue: formatPaperIst(trade.terminalAt),
    metrics: Object.freeze([]),
    note:
      trade.status === "cancelled"
        ? "This paper plan was cancelled before a simulated position was opened."
        : "This paper plan expired before a simulated position was opened."
  });
}

export function createPaperTradePortfolioPresentation(
  portfolio: PaperPortfolioReadModel
): PaperTradePortfolioPresentation {
  const currentNetPnl = portfolio.summary.netTotalPnlToDate;

  return Object.freeze({
    evaluatedAt: formatPaperIst(portfolio.evaluatedAt),
    summary: Object.freeze({
      openTrades: formatPaperNumber(portfolio.summary.openTrades),
      closedTrades: formatPaperNumber(portfolio.summary.closedTrades),
      waitingTrades: formatPaperNumber(portfolio.summary.pendingRequests),
      closedNetPnl: formatPaperMoney(portfolio.summary.netRealizedPnl),
      currentNetPnl:
        currentNetPnl === null ? null : formatPaperMoney(currentNetPnl),
      chargesToDate: formatPaperMoney(
        portfolio.summary.simulatedChargesToDate
      ),
      currentPnlNote:
        currentNetPnl === null
          ? "Current total P&L needs a fresh market price for every open paper trade."
          : null
    }),
    openTrades: Object.freeze(
      portfolio.openTrades.map(openTradePresentation)
    ),
    waitingTrades: Object.freeze(
      portfolio.pendingRequests.map(pendingTradePresentation)
    ),
    closedTrades: Object.freeze(
      portfolio.closedTrades.map(closedTradePresentation)
    ),
    otherHistory: Object.freeze(
      portfolio.terminalRequests.map(terminalTradePresentation)
    ),
    totalRows:
      portfolio.openTrades.length +
      portfolio.pendingRequests.length +
      portfolio.closedTrades.length +
      portfolio.terminalRequests.length
  });
}
