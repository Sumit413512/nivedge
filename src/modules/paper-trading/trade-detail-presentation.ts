import type { CanonicalOptionContractRef } from "../../domain/broker";
import type {
  PaperTradeDetailReadModel,
  PaperTradeDetailPosition
} from "./trade-detail-read-model";
import {
  formatPaperIst,
  formatPaperMoney,
  formatPaperNumber,
  formatPaperPercent,
  paperPnlTone,
  type PaperTradePresentationTone
} from "./presentation-format";

export type PaperTradeStatusTone = PaperTradePresentationTone;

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
  readonly optionContract: CanonicalOptionContractRef | null;
  readonly contractLabel: string | null;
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

function optionContractLabel(
  contract: CanonicalOptionContractRef | null | undefined
): string | null {
  if (contract === null || contract === undefined) return null;
  return `${contract.underlying} · ${contract.expiry} · ${formatPaperNumber(contract.strike)} ${contract.optionSide.toUpperCase()}`;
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
    { label: "Entry", value: formatPaperMoney(position.entryPrice) },
    { label: "Stop Loss", value: formatPaperMoney(position.stopLoss) },
    {
      label: "Target",
      value:
        position.target === null
          ? "Not set"
          : formatPaperMoney(position.target)
    },
    { label: "Quantity", value: formatPaperNumber(position.quantity) },
    { label: "Opened", value: formatPaperIst(position.openedAt) },
    {
      label: "Entry charges",
      value: formatPaperMoney(position.entrySimulatedCharges)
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
    { label: "Exit", value: formatPaperMoney(position.exitPrice) },
    { label: "Closed", value: formatPaperIst(position.closedAt) },
    {
      label: "Exit reason",
      value: position.exitReason.replaceAll("_", " ")
    },
    {
      label: "Total charges",
      value: formatPaperMoney(position.totalSimulatedCharges)
    },
    {
      label: "Gross P&L",
      value: formatPaperMoney(position.grossRealizedPnl)
    },
    {
      label: "Net return",
      value: formatPaperPercent(position.netRealizedReturnPct)
    }
  ];

  return {
    positionState: "closed",
    positionStats: stats,
    pnlLabel: "Net P&L",
    pnlValue: formatPaperMoney(position.netRealizedPnl),
    pnlTone: paperPnlTone(position.netRealizedPnl),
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
    optionContract: trade.request.optionContract ?? null,
    contractLabel: optionContractLabel(trade.request.optionContract),
    side: trade.request.side === "buy" ? "BUY" : "SELL",
    quantity: formatPaperNumber(trade.request.quantity),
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
      setup === null ? null : formatPaperIst(setup.capturedAt),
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
          time: formatPaperIst(entry.createdAt)
        })
      )
    )
  });
}
