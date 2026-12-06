export const cryptoMarketAssets = [
  { symbol: "BTCUSD", name: "Bitcoin", base: "BTC", quote: "USD", krakenPair: "XBTUSD", tradingViewSymbol: "KRAKEN:BTCUSD" },
  { symbol: "ETHUSD", name: "Ethereum", base: "ETH", quote: "USD", krakenPair: "ETHUSD", tradingViewSymbol: "KRAKEN:ETHUSD" },
  { symbol: "SOLUSD", name: "Solana", base: "SOL", quote: "USD", krakenPair: "SOLUSD", tradingViewSymbol: "KRAKEN:SOLUSD" },
  { symbol: "XRPUSD", name: "XRP", base: "XRP", quote: "USD", krakenPair: "XRPUSD", tradingViewSymbol: "KRAKEN:XRPUSD" }
] as const;

export type CryptoMarketSymbol = typeof cryptoMarketAssets[number]["symbol"];
export type CryptoMarketAsset = typeof cryptoMarketAssets[number];
