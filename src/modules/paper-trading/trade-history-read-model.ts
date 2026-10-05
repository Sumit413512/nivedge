import type {
  PaperFollowStatus
} from "../../domain/paper-follow";
import {
  validatePaperTradeContextForRequest,
  type PaperJournalKind
} from "../../domain/paper-trade-context";
import {
  createPaperSetupSnapshot,
  type PaperSetupDirection
} from "../../domain/paper-setup-snapshot";
import type {
  PaperExitReason,
  PaperTradeDirection
} from "../../domain/paper-trading";
import {
  iso8601TimestampMs,
  requireNonEmptyText
} from "../../domain/validation";
import { validatePaperTradingState } from "./aggregate";
import {
  calculateClosedPaperPositionAccounting,
  paperFillSimulatedCharges
} from "./accounting";
import type {
  PaperJournalAggregate,
  PaperJournalRepository
} from "./journal-repository";
import type {
  PaperTradingAggregate,
  PaperTradingRepository
} from "./repository";

export interface PaperTradeHistorySetupSummary {
  readonly opportunityVersionNumber: number;
  readonly direction: PaperSetupDirection;
  readonly sourceName: string;
  readonly sourceLabel: string | null;
  readonly capturedAt: string;
}

export interface PaperTradeHistoryJournalSummary {
  readonly status: "not_created" | "available";
  readonly revision: number | null;
  readonly noteCount: number;
  readonly latestEntryKind: PaperJournalKind | null;
  readonly latestEntryAt: string | null;
}

export interface PaperTradeHistoryOpenPosition {
  readonly status: "open";
  readonly positionId: string;
  readonly direction: PaperTradeDirection;
  readonly entryPrice: number;
  readonly openedAt: string;
  readonly stopLoss: number;
  readonly target: number | null;
  readonly entrySimulatedCharges: number;
  /**
   * History is provider-neutral. Current open P&L requires the separate
   * freshness-bound portfolio read model.
   */
  readonly unrealizedPnl: null;
}

export interface PaperTradeHistoryClosedPosition {
  readonly status: "closed";
  readonly positionId: string;
  readonly direction: PaperTradeDirection;
  readonly entryPrice: number;
  readonly openedAt: string;
  readonly stopLoss: number;
  readonly target: number | null;
  readonly closedAt: string;
  readonly exitPrice: number;
  readonly exitReason: PaperExitReason;
  readonly grossRealizedPnl: number;
  readonly grossRealizedReturnPct: number;
  readonly totalSimulatedCharges: number;
  readonly netRealizedPnl: number;
  readonly netRealizedReturnPct: number;
}

export type PaperTradeHistoryPosition =
  | PaperTradeHistoryOpenPosition
  | PaperTradeHistoryClosedPosition;

export interface PaperTradeHistoryRow {
  readonly requestId: string;
  readonly opportunityVersionId: string;
  readonly revision: number;
  readonly status: PaperFollowStatus;
  readonly symbol: string;
  readonly market: string;
  readonly side: "buy" | "sell";
  readonly quantity: number;
  readonly createdAt: string;
  /** Latest lifecycle event used for deterministic newest-first ordering. */
  readonly activityAt: string;
  readonly setup: PaperTradeHistorySetupSummary | null;
  readonly position: PaperTradeHistoryPosition | null;
  readonly journal: PaperTradeHistoryJournalSummary;
}

export interface PaperTradeHistorySummary {
  readonly totalTrades: number;
  readonly draftTrades: number;
  readonly awaitingMarketDataTrades: number;
  readonly openTrades: number;
  readonly closedTrades: number;
  readonly cancelledTrades: number;
  readonly expiredTrades: number;
  readonly journaledTrades: number;
  readonly journalEntries: number;
  readonly grossRealizedPnl: number;
  readonly simulatedCharges: number;
  readonly netRealizedPnl: number;
}

export interface PaperTradeHistoryReadModel {
  readonly userId: string;
  readonly summary: PaperTradeHistorySummary;
  readonly trades: readonly PaperTradeHistoryRow[];
}

function requirePositiveRevision(
  value: number,
  name: string
): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      `${name} must be a positive safe integer.`
    );
  }
  return value;
}

function finiteTotal(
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

function activityTimestamp(
  aggregate: PaperTradingAggregate
): string {
  const { request, position } = aggregate;

  if (request.status === "completed") {
    if (position?.closedAt === undefined) {
      throw new TypeError(
        "Completed paper trade history requires position.closedAt."
      );
    }
    return position.closedAt;
  }

  if (request.status === "active") {
    if (position === null) {
      throw new TypeError(
        "Active paper trade history requires a position."
      );
    }
    return position.openedAt;
  }

  if (request.status === "cancelled") {
    if (request.cancelledAt === undefined) {
      throw new TypeError(
        "Cancelled paper trade history requires request.cancelledAt."
      );
    }
    return request.cancelledAt;
  }

  if (request.status === "expired") {
    if (request.expiredAt === undefined) {
      throw new TypeError(
        "Expired paper trade history requires request.expiredAt."
      );
    }
    return request.expiredAt;
  }

  return request.createdAt;
}

function setupSummary(
  aggregate: PaperTradingAggregate
): PaperTradeHistorySetupSummary | null {
  if (aggregate.request.setupSnapshot === undefined) {
    return null;
  }

  const setup = createPaperSetupSnapshot(
    aggregate.request.setupSnapshot
  );

  return Object.freeze({
    opportunityVersionNumber:
      setup.opportunityVersionNumber,
    direction: setup.direction,
    sourceName: setup.source.displayName,
    sourceLabel: setup.source.sourceLabel ?? null,
    capturedAt: setup.capturedAt
  });
}

function positionSummary(
  aggregate: PaperTradingAggregate
): PaperTradeHistoryPosition | null {
  const position = aggregate.position;
  if (position === null) return null;

  if (position.status === "open") {
    return Object.freeze({
      status: "open",
      positionId: position.id,
      direction: position.direction,
      entryPrice: position.entryPrice,
      openedAt: position.openedAt,
      stopLoss: position.stopLoss,
      target: position.target,
      entrySimulatedCharges: paperFillSimulatedCharges(
        position.entryEvidence
      ),
      unrealizedPnl: null
    });
  }

  if (
    position.closedAt === undefined ||
    position.exitPrice === undefined ||
    position.exitReason === undefined
  ) {
    throw new TypeError(
      "Closed paper trade history requires complete exit state."
    );
  }

  const accounting = calculateClosedPaperPositionAccounting(
    position
  );

  return Object.freeze({
    status: "closed",
    positionId: position.id,
    direction: position.direction,
    entryPrice: position.entryPrice,
    openedAt: position.openedAt,
    stopLoss: position.stopLoss,
    target: position.target,
    closedAt: position.closedAt,
    exitPrice: position.exitPrice,
    exitReason: position.exitReason,
    grossRealizedPnl: accounting.grossRealizedPnl,
    grossRealizedReturnPct:
      accounting.grossRealizedReturnPct,
    totalSimulatedCharges:
      accounting.totalSimulatedCharges,
    netRealizedPnl: accounting.netRealizedPnl,
    netRealizedReturnPct:
      accounting.netRealizedReturnPct
  });
}

function journalSummary(
  journal: PaperJournalAggregate | null
): PaperTradeHistoryJournalSummary {
  if (journal === null) {
    return Object.freeze({
      status: "not_created",
      revision: null,
      noteCount: 0,
      latestEntryKind: null,
      latestEntryAt: null
    });
  }

  const revision = requirePositiveRevision(
    journal.revision,
    "journalRevision"
  );
  const entries = journal.context.journal;
  const latest =
    entries.length === 0
      ? null
      : entries[entries.length - 1]!;

  return Object.freeze({
    status: "available",
    revision,
    noteCount: entries.length,
    latestEntryKind: latest?.kind ?? null,
    latestEntryAt: latest?.createdAt ?? null
  });
}

function newestFirst(
  left: PaperTradeHistoryRow,
  right: PaperTradeHistoryRow
): number {
  const delta =
    iso8601TimestampMs(
      right.activityAt,
      "right.activityAt"
    ) -
    iso8601TimestampMs(
      left.activityAt,
      "left.activityAt"
    );

  return delta !== 0
    ? delta
    : left.requestId.localeCompare(right.requestId);
}

/**
 * Owner-scoped, provider-neutral paper trade history projection.
 *
 * This read model joins lifecycle aggregates with independently versioned
 * journals in bulk. It intentionally performs no market-data read, so open
 * rows never claim a current unrealized P&L. Closed P&L uses the centralized
 * accounting domain.
 */
export async function readPaperTradeHistory(
  tradingRepository: PaperTradingRepository,
  journalRepository: PaperJournalRepository,
  userIdInput: string
): Promise<PaperTradeHistoryReadModel> {
  const userId = requireNonEmptyText(
    userIdInput,
    "userId"
  );

  const aggregateInputs =
    await tradingRepository.listForUser(userId);
  const journalInputs =
    await journalRepository.listForUser(userId);

  const aggregateByRequest =
    new Map<string, PaperTradingAggregate>();

  for (const aggregateInput of aggregateInputs) {
    const revision = requirePositiveRevision(
      aggregateInput.revision,
      "tradingRevision"
    );
    const state = validatePaperTradingState(
      aggregateInput.request,
      aggregateInput.position
    );

    if (state.request.userId !== userId) {
      throw new TypeError(
        "Paper trade history aggregate userId must match the requested user."
      );
    }
    if (aggregateByRequest.has(state.request.id)) {
      throw new TypeError(
        `Duplicate paper trade history requestId=${state.request.id}.`
      );
    }

    aggregateByRequest.set(
      state.request.id,
      Object.freeze({
        request: state.request,
        position: state.position,
        revision
      })
    );
  }

  const journalByRequest =
    new Map<string, PaperJournalAggregate>();

  for (const journalInput of journalInputs) {
    const requestId = requireNonEmptyText(
      journalInput.context.paperFollowRequestId,
      "journal.paperFollowRequestId"
    );
    if (journalByRequest.has(requestId)) {
      throw new TypeError(
        `Duplicate paper journal history requestId=${requestId}.`
      );
    }

    const aggregate = aggregateByRequest.get(requestId);
    if (aggregate === undefined) {
      throw new TypeError(
        `Paper journal history has no matching lifecycle aggregate for requestId=${requestId}.`
      );
    }

    const revision = requirePositiveRevision(
      journalInput.revision,
      "journalRevision"
    );
    const context =
      validatePaperTradeContextForRequest(
        journalInput.context,
        aggregate.request
      );

    if (context.userId !== userId) {
      throw new TypeError(
        "Paper journal history userId must match the requested user."
      );
    }

    journalByRequest.set(
      requestId,
      Object.freeze({ context, revision })
    );
  }

  const rows: PaperTradeHistoryRow[] = [];
  let draftTrades = 0;
  let awaitingMarketDataTrades = 0;
  let openTrades = 0;
  let closedTrades = 0;
  let cancelledTrades = 0;
  let expiredTrades = 0;
  let journaledTrades = 0;
  let journalEntries = 0;
  let grossRealizedPnl = 0;
  let simulatedCharges = 0;
  let netRealizedPnl = 0;

  for (const aggregate of aggregateByRequest.values()) {
    const { request, revision } = aggregate;
    const position = positionSummary(aggregate);
    const journal = journalSummary(
      journalByRequest.get(request.id) ?? null
    );

    if (journal.status === "available") {
      journaledTrades += 1;
      journalEntries += journal.noteCount;
    }

    switch (request.status) {
      case "draft":
        draftTrades += 1;
        break;
      case "awaiting_market_data":
        awaitingMarketDataTrades += 1;
        break;
      case "active":
        openTrades += 1;
        break;
      case "completed": {
        closedTrades += 1;
        if (position?.status !== "closed") {
          throw new TypeError(
            "Completed paper trade history requires a closed position projection."
          );
        }
        grossRealizedPnl = finiteTotal(
          grossRealizedPnl,
          position.grossRealizedPnl,
          "history.grossRealizedPnl"
        );
        simulatedCharges = finiteTotal(
          simulatedCharges,
          position.totalSimulatedCharges,
          "history.simulatedCharges"
        );
        netRealizedPnl = finiteTotal(
          netRealizedPnl,
          position.netRealizedPnl,
          "history.netRealizedPnl"
        );
        break;
      }
      case "cancelled":
        cancelledTrades += 1;
        break;
      case "expired":
        expiredTrades += 1;
        break;
    }

    rows.push(
      Object.freeze({
        requestId: request.id,
        opportunityVersionId:
          request.opportunityVersionId,
        revision,
        status: request.status,
        symbol: request.orderDraft.instrument.symbol,
        market: request.orderDraft.instrument.market,
        side: request.orderDraft.side,
        quantity: request.orderDraft.quantity,
        createdAt: request.createdAt,
        activityAt: activityTimestamp(aggregate),
        setup: setupSummary(aggregate),
        position,
        journal
      })
    );
  }

  rows.sort(newestFirst);

  return Object.freeze({
    userId,
    summary: Object.freeze({
      totalTrades: rows.length,
      draftTrades,
      awaitingMarketDataTrades,
      openTrades,
      closedTrades,
      cancelledTrades,
      expiredTrades,
      journaledTrades,
      journalEntries,
      grossRealizedPnl,
      simulatedCharges,
      netRealizedPnl
    }),
    trades: Object.freeze([...rows])
  });
}
