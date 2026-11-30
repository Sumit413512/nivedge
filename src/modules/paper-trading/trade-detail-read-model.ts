import type { CanonicalOptionContractRef } from "../../domain/broker";
import type { PaperFollowStatus } from "../../domain/paper-follow";
import {
  validatePaperTradeContextForRequest,
  type PaperJournalEntry
} from "../../domain/paper-trade-context";
import {
  createPaperSetupSnapshot,
  type PaperSetupSnapshot
} from "../../domain/paper-setup-snapshot";
import type {
  PaperExitReason,
  PaperTradeDirection
} from "../../domain/paper-trading";
import { requireNonEmptyText } from "../../domain/validation";
import { validatePaperTradingState } from "./aggregate";
import {
  calculateClosedPaperPositionAccounting,
  paperFillSimulatedCharges
} from "./accounting";
import type {
  PaperJournalRepository, PaperJournalAggregate
} from "./journal-repository";
import type {
  PaperTradingRepository, PaperTradingAggregate
} from "./repository";

export interface PaperTradeDetailRequest {
  readonly requestId: string;
  readonly opportunityVersionId: string;
  readonly status: PaperFollowStatus;
  readonly symbol: string;
  readonly market: string;
  readonly optionContract: CanonicalOptionContractRef | null;
  readonly side: "buy" | "sell";
  readonly quantity: number;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly cancelledAt?: string;
  readonly expiredAt?: string;
}

export interface PaperTradeDetailBasePosition {
  readonly positionId: string;
  readonly direction: PaperTradeDirection;
  readonly quantity: number;
  readonly entryPrice: number;
  readonly openedAt: string;
  readonly stopLoss: number;
  readonly target: number | null;
  readonly entryMethodologyVersion: string;
  readonly entryMarketDataSourceReference: string;
  readonly entrySimulatedCharges: number;
}

export interface PaperTradeDetailOpenPosition
  extends PaperTradeDetailBasePosition {
  readonly status: "open";
  /**
   * No unrealized P&L is projected here because this read model performs no
   * market-data read. Use the freshness-bound portfolio read model for marks.
   */
  readonly unrealizedPnl: null;
}

export interface PaperTradeDetailClosedPosition
  extends PaperTradeDetailBasePosition {
  readonly status: "closed";
  readonly closedAt: string;
  readonly exitPrice: number;
  readonly exitReason: PaperExitReason;
  readonly exitMethodologyVersion: string;
  readonly exitMarketDataSourceReference: string;
  readonly grossRealizedPnl: number;
  readonly grossRealizedReturnPct: number;
  readonly exitSimulatedCharges: number;
  readonly totalSimulatedCharges: number;
  readonly netRealizedPnl: number;
  readonly netRealizedReturnPct: number;
}

export type PaperTradeDetailPosition =
  | PaperTradeDetailOpenPosition
  | PaperTradeDetailClosedPosition;

export interface PaperTradeDetailJournalUnavailable {
  readonly status: "not_created";
  readonly revision: null;
  readonly entries: readonly PaperJournalEntry[];
}

export interface PaperTradeDetailJournalAvailable {
  readonly status: "available";
  readonly revision: number;
  readonly entries: readonly PaperJournalEntry[];
}

export type PaperTradeDetailJournal =
  | PaperTradeDetailJournalUnavailable
  | PaperTradeDetailJournalAvailable;

export interface PaperTradeDetailReadModel {
  readonly userId: string;
  readonly tradingRevision: number;
  readonly request: PaperTradeDetailRequest;
  readonly setupSnapshot: PaperSetupSnapshot | null;
  readonly position: PaperTradeDetailPosition | null;
  readonly journal: PaperTradeDetailJournal;
}

export interface PaperTradeDetailFoundResult {
  readonly status: "ok";
  readonly trade: PaperTradeDetailReadModel;
}

export interface PaperTradeDetailNotFoundResult {
  readonly status: "not_found";
}

export type PaperTradeDetailResult =
  | PaperTradeDetailFoundResult
  | PaperTradeDetailNotFoundResult;

function requireRevision(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      `${name} must be a positive safe integer.`
    );
  }
  return value;
}

function projectRequest(
  request: Parameters<typeof validatePaperTradingState>[0]
): PaperTradeDetailRequest {
  return Object.freeze({
    requestId: request.id,
    opportunityVersionId: request.opportunityVersionId,
    status: request.status,
    symbol: request.orderDraft.instrument.symbol,
    market: request.orderDraft.instrument.market,
    optionContract: request.orderDraft.instrument.optionContract ?? null,
    side: request.orderDraft.side,
    quantity: request.orderDraft.quantity,
    createdAt: request.createdAt,
    expiresAt: request.expiresAt,
    ...(request.cancelledAt === undefined
      ? {}
      : { cancelledAt: request.cancelledAt }),
    ...(request.expiredAt === undefined
      ? {}
      : { expiredAt: request.expiredAt })
  });
}

function projectPosition(
  position: NonNullable<
    ReturnType<typeof validatePaperTradingState>["position"]
  >
): PaperTradeDetailPosition {
  const base: PaperTradeDetailBasePosition = {
    positionId: position.id,
    direction: position.direction,
    quantity: position.quantity,
    entryPrice: position.entryPrice,
    openedAt: position.openedAt,
    stopLoss: position.stopLoss,
    target: position.target,
    entryMethodologyVersion:
      position.entryEvidence.methodologyVersion,
    entryMarketDataSourceReference:
      position.entryEvidence.marketDataSourceReference,
    entrySimulatedCharges: paperFillSimulatedCharges(
      position.entryEvidence
    )
  };

  if (position.status === "open") {
    return Object.freeze({
      ...base,
      status: "open",
      unrealizedPnl: null
    });
  }

  if (
    position.exitEvidence === undefined ||
    position.closedAt === undefined ||
    position.exitPrice === undefined ||
    position.exitReason === undefined
  ) {
    throw new TypeError(
      "Closed paper trade detail requires complete exit evidence."
    );
  }

  const accounting = calculateClosedPaperPositionAccounting(
    position
  );

  return Object.freeze({
    ...base,
    status: "closed",
    closedAt: position.closedAt,
    exitPrice: position.exitPrice,
    exitReason: position.exitReason,
    exitMethodologyVersion:
      position.exitEvidence.methodologyVersion,
    exitMarketDataSourceReference:
      position.exitEvidence.marketDataSourceReference,
    grossRealizedPnl: accounting.grossRealizedPnl,
    grossRealizedReturnPct:
      accounting.grossRealizedReturnPct,
    exitSimulatedCharges:
      accounting.exitSimulatedCharges,
    totalSimulatedCharges:
      accounting.totalSimulatedCharges,
    netRealizedPnl: accounting.netRealizedPnl,
    netRealizedReturnPct:
      accounting.netRealizedReturnPct
  });
}

/**
 * Owner-scoped, persistence-neutral paper trade detail projection.
 *
 * This read model composes the paper lifecycle aggregate with the independently
 * versioned append-only journal. It performs no market-data read and therefore
 * never fabricates an unrealized P&L mark. Journal absence is represented
 * explicitly as `not_created` rather than by inventing an empty persisted
 * aggregate.
 */
export async function readPaperTradeDetail(
  tradingRepository: PaperTradingRepository,
  journalRepository: PaperJournalRepository,
  userIdInput: string,
  requestIdInput: string
): Promise<PaperTradeDetailResult> {
  const userId = requireNonEmptyText(userIdInput, "userId");
  const requestId = requireNonEmptyText(
    requestIdInput,
    "requestId"
  );

  const aggregateInput =
    await tradingRepository.findByRequestId(
      userId,
      requestId
    );
  if (aggregateInput === null) {
    return { status: "not_found" };
  }

  const tradingRevision = requireRevision(
    aggregateInput.revision,
    "tradingRevision"
  );
  const state = validatePaperTradingState(
    aggregateInput.request,
    aggregateInput.position
  );

  if (
    state.request.userId !== userId ||
    state.request.id !== requestId
  ) {
    throw new TypeError(
      "Paper trading repository returned an aggregate outside the requested owner/request scope."
    );
  }

  const setupSnapshot =
    state.request.setupSnapshot === undefined
      ? null
      : createPaperSetupSnapshot(
          state.request.setupSnapshot
        );

  const journalAggregate =
    await journalRepository.findByRequestId(
      userId,
      requestId
    );

  if (journalAggregate !== null) {
    return { status: "ok", trade: projectPaperTradeDetailSnapshot(aggregateInput, journalAggregate, userId, requestId) };
  }

  const journal: PaperTradeDetailJournal = Object.freeze({
      status: "not_created",
      revision: null,
      entries: Object.freeze([])
    });

  return {
    status: "ok",
    trade: Object.freeze({
      userId,
      tradingRevision,
      request: projectRequest(state.request),
      setupSnapshot,
      position:
        state.position === null
          ? null
          : projectPosition(state.position),
      journal
    })
  };
}

/** Shared pure projection for an already-loaded, owner-bound persisted pair. */
export function projectPaperTradeDetailSnapshot(
  aggregate: PaperTradingAggregate,
  journal: PaperJournalAggregate,
  userId: string,
  requestId: string
): PaperTradeDetailReadModel {
  const state = validatePaperTradingState(aggregate.request, aggregate.position);
  if (state.request.userId !== requireNonEmptyText(userId, "userId") || state.request.id !== requireNonEmptyText(requestId, "requestId")) {
    throw new TypeError("Paper trade snapshot is outside the requested owner/request scope.");
  }
  const context = validatePaperTradeContextForRequest(journal.context, state.request);
  return Object.freeze({
    userId, tradingRevision: requireRevision(aggregate.revision, "tradingRevision"), request: projectRequest(state.request),
    setupSnapshot: state.request.setupSnapshot === undefined ? null : createPaperSetupSnapshot(state.request.setupSnapshot),
    position: state.position === null ? null : projectPosition(state.position),
    journal: Object.freeze({ status: "available", revision: requireRevision(journal.revision, "journalRevision"), entries: Object.freeze([...context.journal]) })
  });
}
