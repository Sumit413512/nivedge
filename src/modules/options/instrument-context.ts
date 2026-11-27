import { indianOptionsUnderlyings, requireIsoDate, type IndianOptionsUnderlying } from "../../domain/options-market-data";

export function readUnderlying(value: string | string[] | undefined): IndianOptionsUnderlying | undefined {
  return indianOptionsUnderlyings.find(symbol => symbol === value);
}

export function readExpiry(value: string | string[] | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  try { return requireIsoDate(value, "expiry"); } catch { return undefined; }
}

export function instrumentHref(path: string, symbol: IndianOptionsUnderlying, expiry?: string, fragment = "") {
  const query = new URLSearchParams({ symbol });
  if (expiry) query.set("expiry", expiry);
  return `${path}?${query}${fragment}`;
}
