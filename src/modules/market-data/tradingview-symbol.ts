const indexSymbols: Readonly<Record<string, string>> = {
  NIFTY: "NSE:NIFTY",
  BANKNIFTY: "NSE:BANKNIFTY",
  FINNIFTY: "NSE:CNXFINANCE"
};

const supportedCashMarkets = new Set(["NSE", "BSE"]);
const reviewedCryptoSymbols: Readonly<Record<string, string>> = {
  BTCUSD: "KRAKEN:BTCUSD",
  ETHUSD: "KRAKEN:ETHUSD",
  SOLUSD: "KRAKEN:SOLUSD",
  XRPUSD: "KRAKEN:XRPUSD"
};

export interface TradingViewInstrument {
  readonly symbol: string;
  readonly market?: string;
}

/**
 * Maps reviewed NIVEDGE instrument context to TradingView's public symbol
 * namespace. Unsupported/ambiguous instruments fail closed instead of
 * guessing an exchange or contract.
 */
export function resolveTradingViewSymbol(
  instrument: TradingViewInstrument
): string | null {
  const symbol = instrument.symbol.trim().toUpperCase();
  if (!symbol) return null;

  const reviewedIndex = indexSymbols[symbol];
  if (reviewedIndex) return reviewedIndex;

  const market = instrument.market?.trim().toUpperCase();
  if (market === "KRAKEN") return reviewedCryptoSymbols[symbol] ?? null;
  if (!market || !supportedCashMarkets.has(market)) return null;
  if (!/^[A-Z0-9][A-Z0-9._&-]{0,39}$/.test(symbol)) return null;

  return `${market}:${symbol}`;
}
