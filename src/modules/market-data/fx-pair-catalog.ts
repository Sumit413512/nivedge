import type { FxCurrency } from "./fx-reference";

export type FxPairCurrency = "EUR" | FxCurrency;
export type FxPairCode =
  | "USDINR"
  | "EURINR"
  | "GBPINR"
  | "EURUSD"
  | "GBPUSD"
  | "USDJPY"
  | "USDCHF"
  | "AUDUSD"
  | "USDCAD"
  | "USDSGD";

export interface FxPairDefinition {
  readonly code: FxPairCode;
  readonly base: FxPairCurrency;
  readonly quote: FxPairCurrency;
  readonly label: string;
  readonly pipSize: number;
  readonly priceDecimals: number;
}

export const fxPairCatalog: readonly FxPairDefinition[] = Object.freeze([
  { code: "USDINR", base: "USD", quote: "INR", label: "US dollar / Indian rupee", pipSize: 0.0001, priceDecimals: 4 },
  { code: "EURINR", base: "EUR", quote: "INR", label: "Euro / Indian rupee", pipSize: 0.0001, priceDecimals: 4 },
  { code: "GBPINR", base: "GBP", quote: "INR", label: "Pound sterling / Indian rupee", pipSize: 0.0001, priceDecimals: 4 },
  { code: "EURUSD", base: "EUR", quote: "USD", label: "Euro / US dollar", pipSize: 0.0001, priceDecimals: 5 },
  { code: "GBPUSD", base: "GBP", quote: "USD", label: "Pound sterling / US dollar", pipSize: 0.0001, priceDecimals: 5 },
  { code: "USDJPY", base: "USD", quote: "JPY", label: "US dollar / Japanese yen", pipSize: 0.01, priceDecimals: 3 },
  { code: "USDCHF", base: "USD", quote: "CHF", label: "US dollar / Swiss franc", pipSize: 0.0001, priceDecimals: 5 },
  { code: "AUDUSD", base: "AUD", quote: "USD", label: "Australian dollar / US dollar", pipSize: 0.0001, priceDecimals: 5 },
  { code: "USDCAD", base: "USD", quote: "CAD", label: "US dollar / Canadian dollar", pipSize: 0.0001, priceDecimals: 5 },
  { code: "USDSGD", base: "USD", quote: "SGD", label: "US dollar / Singapore dollar", pipSize: 0.0001, priceDecimals: 5 }
] as const);

const fxPairCodes = new Set<FxPairCode>(fxPairCatalog.map((pair) => pair.code));

export function readFxPairCode(value: unknown): FxPairCode | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return fxPairCodes.has(normalized as FxPairCode)
    ? normalized as FxPairCode
    : null;
}

export function fxPairDefinition(code: FxPairCode): FxPairDefinition {
  const pair = fxPairCatalog.find((item) => item.code === code);
  if (!pair) throw new TypeError("Unsupported FX pair.");
  return pair;
}
