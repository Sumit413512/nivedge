import type {
  PaperTradeDetailReadModel,
  PaperTradeDetailPosition
} from "./trade-detail-read-model";

export type PaperTradeStatusTone =
  | "neutral"
  | "pending"
  | "active"
  | "positive"
  | "negative";

export interface PaperTradeDetailStat {
  readonly label: string;
  readonly value: string;
}

export interface PaperTradeDetailJournalItem {
  readonly id: string;
  readonly label: string;
  readonly note: string;
  readonly time: string;
}

export interface PaperTradeDetailPresentation {
  readonly symbol: string;
  readonly market: string;
  readonly side: "BUY" | "SELL";
  readonly quantity: string;
  readonly statusLabel: string;
  readonly statusTone: PaperTradeStatusTone;
  readonly requestId: string;
  readonly setupTitle: string;
  readonly setupSource: string;
  readonly setupCapturedAt: string | null;
  readonly setupVersion: string | null;
  readonly positionState: "none" | "open" | "closed";
  readonly positionStats: readonly PaperTradeDetailStat[];
  readonly pnlLabel: string | null;
  readonly pnlValue: string | null;
  readonly pnlTone: PaperTradeStatusTone;
  readonly marketDataNote: string | null;
  readonly journalLabel: string;
  readonly journal: readonly PaperTradeDetailJournalItem[];
}

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const numberFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short"
});

function formatMoney(value: number): string {
  return currencyFormatter.format(value);
}

function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

function formatPercent(value: number): string {
  return `${numberFormatter.format(value)}%`;
}

function formatIst(timestamp: string): string {
  return `${dateTimeFormatter.format(new Date(timestamp))} IST`;
}

function pnlTone(value: number): PaperTradeStatusTone {
  if (value > 0) return "positive";
  if (value < 0) return "negative";
  return "neutral";
}

function statusPresentation(
  status: PaperTradeDetailReadModel["request"]["status"]
): Pick<PaperTradeDetailPresentation, "statusLabel" | "statusTone"> {
  switch (status) {
    case "draft":
      return { statusLabel: "Draft", statusTone: "neutral" };
    case "awaiting_market_data":
      return { statusLabel: "Waiting for market data", statusTone: "pending" };
    case "active":
      return { statusLabel: "Open", statusTone: "active" };
    case "completed":
      return { statusLabel: "Closed", statusTone: "neutral" };
    case "cancelled":
      return { statusLabel: "Cancelled", statusTone: "neutral" };
    case "expired":
      return { statusLabel: "Expired", statusTone: "neutral" };
  }
}

function journalLabel(kind: string): string {
  switch (kind) {
    case "plan_note":
      return "Plan note";
    case "management_note":
      return "Trade update";
    case "review_note":
      return "Review note";
    default:
      return "Trade note";
  }
}

function positionPresentation(
  position: PaperTradeDetailPosition | null
): Pick<
  PaperTradeDetailPresentation,
  | "positionState"
  | "positionStats"
  | "pnlLabel"
  | "pnlValue"
  | "pnlTone"
  | "marketDataNote"
> {
  if (position === null) {
    return {
      positionState: "none",
      positionStats: [],
      pnlLabel: null,
      pnlValue: null,
      pnlTone: "neutral",
      marketDataNote: null
    };
  }

  const base: PaperTradeDetailStat[] = [
    { label: "Entry", value: formatMoney(position.entryPrice) },
    { label: "Stop Loss", value: formatMoney(position.stopLoss) },
    {
      label: "Target",
      value: position.target === null ? "Not set" : formatMoney(position.target)
    },
    { label: "Quantity", value: formatNumber(position.quantity) },
    { label: "Opened", value: formatIst(position.openedAt) },
    {
      label: "Entry charges",
      value: formatMoney(position.entrySimulatedCharges)
    }
  ];

  if (position.status === "open") {
    return {
      positionState: "open",
      positionStats: base,
      pnlLabel: "Current P&L",
      pnlValue: null,
      pnlTone: "neutral",
      marketDataNote:
        "Current P&L is shown only when a fresh market price is available."
    };
  }

  const stats: PaperTradeDetailStat[] = [
    ...base,
    { label: "Exit", value: formatMoney(position.exitPrice) },
    { label: "Closed", value: formatIst(position.closedAt) },
    { label: "Exit reason", value: position.exitReason.replaceAll("_", " ") },
    {
      label: "Total charges",
      value: formatMoney(position.totalSimulatedCharges)
    },
    {
      label: "Gross P&L",
      value: formatMoney(position.grossRealizedPnl)
    },
    {
      label: "Net return",
      value: formatPercent(position.netRealizedReturnPct)
    }
  ];

  return {
    positionState: "closed",
    positionStats: stats,
    pnlLabel: "Net P&L",
    pnlValue: formatMoney(position.netRealizedPnl),
    pnlTone: pnlTone(position.netRealizedPnl),
    marketDataNote: null
  };
}

export function createPaperTradeDetailPresentation(
  trade: PaperTradeDetailReadModel
): PaperTradeDetailPresentation {
  const status = statusPresentation(trade.request.status);
  const position = positionPresentation(trade.position);
  const setup = trade.setupSnapshot;

  return Object.freeze({
    symbol: trade.request.symbol,
    market: trade.request.market,
    side: trade.request.side === "buy" ? "BUY" : "SELL",
    quantity: formatNumber(trade.request.quantity),
    ...status,
    requestId: trade.request.requestId,
    setupTitle:
      setup === null
        ? "Trade setup unavailable"
        : `Setup v${setup.opportunityVersionNumber}`,
    setupSource:
      setup === null
        ? "Source details unavailable"
        : setup.source.sourceLabel ?? setup.source.displayName,
    setupCapturedAt:
      setup === null ? null : formatIst(setup.capturedAt),
    setupVersion:
      setup === null ? null : setup.opportunityVersionId,
    ...position,
    journalLabel:
      trade.journal.status === "not_created"
        ? "No notes yet"
        : `${trade.journal.entries.length} trade note${trade.journal.entries.length === 1 ? "" : "s"}`,
    journal: Object.freeze(
      trade.journal.entries.map((entry) =>
        Object.freeze({
          id: entry.id,
          label: journalLabel(entry.kind),
          note: entry.note,
          time: formatIst(entry.createdAt)
        })
      )
    )
  });
}
