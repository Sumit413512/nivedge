import {
  validateOptionChainObservation,
  type IndianOptionsUnderlying,
  type OptionChainObservation,
  type OptionChainStrikeObservation
} from "../../domain/options-market-data";
import {
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";

/**
 * Evidence that an approved provider adapter returned the complete tradable
 * strike set for one exact underlying / expiry / observation.
 *
 * This is deliberately separate from OptionChainObservation. A future provider
 * adapter must earn this evidence from reviewed provider semantics; callers must
 * never infer completeness merely because the returned rows look contiguous.
 */
export interface CompleteOptionChainEvidence {
  readonly completeness: "complete";
  readonly coverageReference: string;
  readonly underlying: IndianOptionsUnderlying;
  readonly expiry: string;
  readonly sourceReference: string;
  readonly observedAt: string;
  readonly strikeCount: number;
  readonly lowestStrike: number;
  readonly highestStrike: number;
}

export interface CompleteOptionChainMetrics {
  readonly coverageReference: string;
  readonly totalCallOpenInterest: number | null;
  readonly totalPutOpenInterest: number | null;
  readonly putCallRatio: number | null;
  readonly maxPain: number | null;
}

function requirePositiveFinite(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} must be a finite number greater than zero.`);
  }
  return value;
}

function requirePositiveSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer.`);
  }
  return value;
}

/**
 * Normalizes and binds provider-supplied completeness evidence to one exact,
 * already validated Option Chain observation.
 *
 * This helper intentionally proves only that the evidence is internally bound
 * to the returned observation. The provider adapter is still responsible for
 * earning the coverage claim from reviewed/licensed provider semantics.
 */
export function validateCompleteOptionChainEvidence(
  input: CompleteOptionChainEvidence,
  observation: OptionChainObservation
): CompleteOptionChainEvidence {
  if (input.completeness !== "complete") {
    throw new TypeError(
      "Option Chain completeness evidence must explicitly be complete."
    );
  }

  const coverageReference = requireNonEmptyText(
    input.coverageReference,
    "coverageReference"
  );
  const sourceReference = requireNonEmptyText(
    input.sourceReference,
    "sourceReference"
  );
  const observedAt = requireIso8601Timestamp(
    input.observedAt,
    "observedAt"
  );
  const strikeCount = requirePositiveSafeInteger(
    input.strikeCount,
    "strikeCount"
  );
  const lowestStrike = requirePositiveFinite(
    input.lowestStrike,
    "lowestStrike"
  );
  const highestStrike = requirePositiveFinite(
    input.highestStrike,
    "highestStrike"
  );

  if (input.underlying !== observation.underlying) {
    throw new TypeError(
      "Option Chain completeness evidence is bound to a different underlying."
    );
  }
  if (input.expiry !== observation.expiry) {
    throw new TypeError(
      "Option Chain completeness evidence is bound to a different expiry."
    );
  }
  if (sourceReference !== observation.sourceReference) {
    throw new TypeError(
      "Option Chain completeness evidence is bound to a different source observation."
    );
  }
  if (observedAt !== observation.observedAt) {
    throw new TypeError(
      "Option Chain completeness evidence is bound to a different observation timestamp."
    );
  }
  if (strikeCount !== observation.strikes.length) {
    throw new TypeError(
      "Option Chain completeness evidence strike count does not match the observation."
    );
  }

  const first = observation.strikes[0];
  const last = observation.strikes[observation.strikes.length - 1];
  if (!first || !last) {
    throw new TypeError(
      "Complete Option Chain evidence requires at least one validated strike."
    );
  }
  if (lowestStrike !== first.strike || highestStrike !== last.strike) {
    throw new TypeError(
      "Option Chain completeness evidence strike bounds do not match the observation."
    );
  }
  if (lowestStrike > highestStrike) {
    throw new TypeError(
      "Option Chain completeness evidence has invalid strike bounds."
    );
  }

  return {
    completeness: "complete",
    coverageReference,
    underlying: observation.underlying,
    expiry: observation.expiry,
    sourceReference,
    observedAt,
    strikeCount,
    lowestStrike,
    highestStrike
  };
}

function safeOpenInterestTotals(
  strikes: readonly OptionChainStrikeObservation[]
): {
  readonly call: number;
  readonly put: number;
} | null {
  let call = 0;
  let put = 0;

  for (const row of strikes) {
    if (row.call.openInterest === null || row.put.openInterest === null) {
      return null;
    }

    const nextCall = call + row.call.openInterest;
    const nextPut = put + row.put.openInterest;
    if (!Number.isSafeInteger(nextCall) || !Number.isSafeInteger(nextPut)) {
      return null;
    }
    call = nextCall;
    put = nextPut;
  }

  return { call, put };
}

function deriveMaxPain(
  strikes: readonly OptionChainStrikeObservation[],
  totalOpenInterest: number
): number | null {
  if (strikes.length === 0 || totalOpenInterest <= 0) return null;

  let selectedStrike: number | null = null;
  let selectedPayout = Number.POSITIVE_INFINITY;

  for (const settlement of strikes) {
    let payout = 0;

    for (const row of strikes) {
      const callOi = row.call.openInterest;
      const putOi = row.put.openInterest;
      if (callOi === null || putOi === null) return null;

      payout +=
        callOi * Math.max(0, settlement.strike - row.strike) +
        putOi * Math.max(0, row.strike - settlement.strike);
    }

    if (!Number.isFinite(payout)) return null;

    if (
      payout < selectedPayout ||
      (payout === selectedPayout &&
        (selectedStrike === null || settlement.strike < selectedStrike))
    ) {
      selectedPayout = payout;
      selectedStrike = settlement.strike;
    }
  }

  return selectedStrike;
}

/**
 * Derives chain-wide metrics only after explicit, observation-bound completeness
 * evidence has been supplied by a reviewed provider adapter.
 *
 * Missing OI, unsafe aggregate OI, zero call OI, or zero total OI fail closed to
 * unavailable metrics. No market-data read, persistence, broker call or timer is
 * performed here.
 */
export function deriveCompleteOptionChainMetrics(
  observationInput: OptionChainObservation,
  evidenceInput: CompleteOptionChainEvidence
): CompleteOptionChainMetrics {
  const observation = validateOptionChainObservation(observationInput);
  const evidence = validateCompleteOptionChainEvidence(
    evidenceInput,
    observation
  );
  const totals = safeOpenInterestTotals(observation.strikes);

  if (totals === null) {
    return {
      coverageReference: evidence.coverageReference,
      totalCallOpenInterest: null,
      totalPutOpenInterest: null,
      putCallRatio: null,
      maxPain: null
    };
  }

  const totalOpenInterest = totals.call + totals.put;
  if (!Number.isSafeInteger(totalOpenInterest)) {
    return {
      coverageReference: evidence.coverageReference,
      totalCallOpenInterest: null,
      totalPutOpenInterest: null,
      putCallRatio: null,
      maxPain: null
    };
  }

  return {
    coverageReference: evidence.coverageReference,
    totalCallOpenInterest: totals.call,
    totalPutOpenInterest: totals.put,
    putCallRatio: totals.call > 0 ? totals.put / totals.call : null,
    maxPain: deriveMaxPain(observation.strikes, totalOpenInterest)
  };
}
