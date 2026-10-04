import {
  createPaperFillEvidence,
  type PaperFillEvidence
} from "../../domain/paper-follow";
import {
  validatePaperPositionSnapshot,
  type PaperPosition
} from "../../domain/paper-trading";

export interface PaperOpenPositionAccounting {
  readonly grossUnrealizedPnl: number;
  readonly grossUnrealizedReturnPct: number;
  readonly entrySimulatedCharges: number;
  /**
   * Gross mark-to-market P&L less charges already incurred at entry.
   * Future exit charges are intentionally unknown until an exit fill exists.
   */
  readonly netPnlToDate: number;
  readonly netReturnPctToDate: number;
}

export interface PaperClosedPositionAccounting {
  readonly grossRealizedPnl: number;
  readonly grossRealizedReturnPct: number;
  readonly entrySimulatedCharges: number;
  readonly exitSimulatedCharges: number;
  readonly totalSimulatedCharges: number;
  readonly netRealizedPnl: number;
  readonly netRealizedReturnPct: number;
}

function requireFinite(
  value: number,
  name: string
): number {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number.`);
  }
  return value;
}

function requirePositiveFinite(
  value: number,
  name: string
): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(
      `${name} must be a finite number greater than zero.`
    );
  }
  return value;
}

function pnlFor(
  position: PaperPosition,
  currentPrice: number
): number {
  const perUnit =
    position.direction === "long"
      ? currentPrice - position.entryPrice
      : position.entryPrice - currentPrice;

  return requireFinite(
    perUnit * position.quantity,
    "paperAccounting.grossPnl"
  );
}

function returnPctFor(
  position: PaperPosition,
  pnl: number
): number {
  const entryTurnover = requirePositiveFinite(
    position.entryPrice * position.quantity,
    "paperAccounting.entryTurnover"
  );

  return requireFinite(
    (pnl / entryTurnover) * 100,
    "paperAccounting.returnPct"
  );
}

/**
 * Returns simulated charges explicitly recorded on a validated paper fill.
 *
 * Slippage is NOT returned here because it is already embedded in the
 * simulated fill price and therefore already affects gross P&L.
 */
export function paperFillSimulatedCharges(
  evidenceInput: PaperFillEvidence
): number {
  const evidence = createPaperFillEvidence(
    evidenceInput
  );

  return requireFinite(
    evidence.executionFriction?.totalSimulatedCharges ?? 0,
    "paperFillSimulatedCharges"
  );
}

export function calculateOpenPaperPositionAccounting(
  positionInput: PaperPosition,
  markPriceInput: number
): PaperOpenPositionAccounting {
  const position = validatePaperPositionSnapshot(
    positionInput
  );
  if (position.status !== "open") {
    throw new TypeError(
      "Open paper accounting requires an open paper position."
    );
  }

  const markPrice = requirePositiveFinite(
    markPriceInput,
    "markPrice"
  );
  const grossUnrealizedPnl = pnlFor(
    position,
    markPrice
  );
  const entrySimulatedCharges =
    paperFillSimulatedCharges(
      position.entryEvidence
    );
  const netPnlToDate = requireFinite(
    grossUnrealizedPnl - entrySimulatedCharges,
    "paperAccounting.netPnlToDate"
  );

  return {
    grossUnrealizedPnl,
    grossUnrealizedReturnPct: returnPctFor(
      position,
      grossUnrealizedPnl
    ),
    entrySimulatedCharges,
    netPnlToDate,
    netReturnPctToDate: returnPctFor(
      position,
      netPnlToDate
    )
  };
}

export function calculateClosedPaperPositionAccounting(
  positionInput: PaperPosition
): PaperClosedPositionAccounting {
  const position = validatePaperPositionSnapshot(
    positionInput
  );
  if (
    position.status !== "closed" ||
    position.exitEvidence === undefined ||
    position.realizedPnl === undefined ||
    position.realizedReturnPct === undefined
  ) {
    throw new TypeError(
      "Closed paper accounting requires a closed paper position with exit evidence."
    );
  }

  const grossRealizedPnl = requireFinite(
    position.realizedPnl,
    "position.realizedPnl"
  );
  const grossRealizedReturnPct = requireFinite(
    position.realizedReturnPct,
    "position.realizedReturnPct"
  );
  const entrySimulatedCharges =
    paperFillSimulatedCharges(
      position.entryEvidence
    );
  const exitSimulatedCharges =
    paperFillSimulatedCharges(
      position.exitEvidence
    );
  const totalSimulatedCharges = requireFinite(
    entrySimulatedCharges + exitSimulatedCharges,
    "paperAccounting.totalSimulatedCharges"
  );
  const netRealizedPnl = requireFinite(
    grossRealizedPnl - totalSimulatedCharges,
    "paperAccounting.netRealizedPnl"
  );

  return {
    grossRealizedPnl,
    grossRealizedReturnPct,
    entrySimulatedCharges,
    exitSimulatedCharges,
    totalSimulatedCharges,
    netRealizedPnl,
    netRealizedReturnPct: returnPctFor(
      position,
      netRealizedPnl
    )
  };
}
