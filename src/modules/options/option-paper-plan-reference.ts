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
  readonly instrument: string;
  readonly lotSize: number;
  readonly tickSize: number;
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

function positiveSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 10_000_000) {
    throw new TypeError(name + " must be a positive safe integer.");
  }
  return value;
}

export function optionPaperPlanPriceAligned(
  value: number,
  tickSize: number
): boolean {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(tickSize) || tickSize <= 0) {
    return false;
  }
  const units = value / tickSize;
  return Math.abs(units - Math.round(units)) <= 1e-8;
}

export function optionPaperPlanQuantityAligned(
  quantity: number,
  lotSize: number
): boolean {
  return (
    Number.isSafeInteger(quantity) &&
    quantity > 0 &&
    Number.isSafeInteger(lotSize) &&
    lotSize > 0 &&
    quantity % lotSize === 0
  );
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
  const price = positiveFinite(input.price, "reference.price");
  const tickSize = positiveFinite(input.tickSize, "reference.tickSize");
  const lotSize = positiveSafeInteger(input.lotSize, "reference.lotSize");
  if (!optionPaperPlanPriceAligned(price, tickSize)) {
    throw new TypeError("Option paper-plan reference price does not align to the verified tick size.");
  }

  return Object.freeze({
    underlying: input.underlying,
    expiry: requireIsoDate(input.expiry, "reference.expiry"),
    strike: positiveFinite(input.strike, "reference.strike"),
    optionSide: input.optionSide,
    price,
    instrument: (() => {
      const instrument = requireNonEmptyText(input.instrument, "reference.instrument").toUpperCase();
      if (!/^NFO:[A-Z0-9][A-Z0-9._& -]{0,79}$/.test(instrument)) {
        throw new TypeError("Option paper-plan reference instrument is invalid.");
      }
      return instrument;
    })(),
    lotSize,
    tickSize,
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
