import {
  indianOptionsUnderlyings,
  requireIsoDate,
  type IndianOptionsUnderlying
} from "../../domain/options-market-data";
import {
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import type { OptionSide } from "./instrument-context";

export interface OptionPaperPlanReference {
  readonly underlying: IndianOptionsUnderlying;
  readonly expiry: string;
  readonly strike: number;
  readonly optionSide: OptionSide;
  readonly price: number;
  readonly sourceLabel: string;
  readonly observedAt: string;
  readonly ageMs: number;
  readonly policyReference: string;
}

function positiveFinite(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(name + " must be a finite number greater than zero.");
  }
  return value;
}

export function createOptionPaperPlanReference(
  input: OptionPaperPlanReference
): OptionPaperPlanReference {
  if (!(indianOptionsUnderlyings as readonly string[]).includes(input.underlying)) {
    throw new TypeError("Option paper-plan reference underlying is not supported.");
  }
  if (input.optionSide !== "call" && input.optionSide !== "put") {
    throw new TypeError("Option paper-plan reference side is invalid.");
  }
  if (!Number.isSafeInteger(input.ageMs) || input.ageMs < 0) {
    throw new TypeError("Option paper-plan reference age must be a non-negative safe integer.");
  }

  return Object.freeze({
    underlying: input.underlying,
    expiry: requireIsoDate(input.expiry, "reference.expiry"),
    strike: positiveFinite(input.strike, "reference.strike"),
    optionSide: input.optionSide,
    price: positiveFinite(input.price, "reference.price"),
    sourceLabel: requireNonEmptyText(
      input.sourceLabel,
      "reference.sourceLabel"
    ),
    observedAt: requireIso8601Timestamp(
      input.observedAt,
      "reference.observedAt"
    ),
    ageMs: input.ageMs,
    policyReference: requireNonEmptyText(
      input.policyReference,
      "reference.policyReference"
    )
  });
}

export function optionPaperPlanReferenceMatches(
  reference: OptionPaperPlanReference,
  selection: {
    readonly underlying: IndianOptionsUnderlying;
    readonly expiry?: string;
    readonly strike?: number;
    readonly optionSide?: OptionSide;
  }
): boolean {
  return (
    reference.underlying === selection.underlying &&
    reference.expiry === selection.expiry &&
    reference.strike === selection.strike &&
    reference.optionSide === selection.optionSide
  );
}
