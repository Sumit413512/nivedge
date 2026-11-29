import { indianOptionsUnderlyings, requireIsoDate, type IndianOptionsUnderlying } from "../../domain/options-market-data";

export type OptionSide = "call" | "put";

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
