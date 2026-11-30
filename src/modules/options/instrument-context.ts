import { indianOptionsUnderlyings, requireIsoDate, type IndianOptionsUnderlying } from "../../domain/options-market-data";

export type OptionSide = "call" | "put";

export interface InstrumentContextSelection {
  readonly symbol?: IndianOptionsUnderlying;
  readonly expiry?: string;
  readonly strike?: number;
  readonly optionSide?: OptionSide;
}

export function readUnderlying(value: string | string[] | undefined): IndianOptionsUnderlying | undefined {
  return indianOptionsUnderlyings.find(symbol => symbol === value);
}

export function readExpiry(value: string | string[] | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  try { return requireIsoDate(value, "expiry"); } catch { return undefined; }
}

export function readOptionSide(value: string | string[] | undefined): OptionSide | undefined {
  return value === "call" || value === "put" ? value : undefined;
}

export function readInstrumentContext(
  params: Record<string, string | string[] | undefined>
): InstrumentContextSelection {
  const symbol = readUnderlying(params.symbol);
  if (!symbol) return {};

  const expiry = readExpiry(params.expiry);
  const strikeValue =
    typeof params.strike === "string" && /^[0-9]{1,12}(?:\.[0-9]{1,4})?$/.test(params.strike)
      ? Number(params.strike)
      : 0;
  const strike = expiry && Number.isFinite(strikeValue) && strikeValue > 0
    ? strikeValue
    : undefined;
  const optionSide = strike !== undefined ? readOptionSide(params.option) : undefined;

  return { symbol, expiry, strike, optionSide };
}

export function instrumentHref(
  path: string,
  symbol: IndianOptionsUnderlying,
  expiry?: string,
  fragment = "",
  strike?: number,
  optionSide?: OptionSide
) {
  const query = new URLSearchParams({ symbol });
  if (expiry) query.set("expiry", expiry);
  if (strike !== undefined) query.set("strike", String(strike));
  if (optionSide) query.set("option", optionSide);
  return `${path}?${query}${fragment}`;
}
